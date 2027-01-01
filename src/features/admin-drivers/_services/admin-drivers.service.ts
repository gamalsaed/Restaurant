import "server-only";

import { generateId } from "better-auth";
import { getDriverCode } from "@/app/[locale]/(admin)/admin/orders/[orderId]/_utils/driver-dialog.utils";
import {
  accountAuditActions,
  accountStateSelect,
  getAccountData,
  getAccountState,
  getAccountStatus,
} from "@/features/admin-customers/_services/admin-customers.service";
import type {
  AccountChange,
  AccountStatus,
  ChangedAccount,
} from "@/features/admin-customers/_types/admin-customers.types";
import {
  getExpectedAccount,
  isAllowedFrom,
  isSameAccount,
} from "@/features/admin-customers/_utils/customer.utils";
import {
  toTripSummary,
  tripSummarySelect,
} from "@/features/admin-orders/_services/admin-delivery-trips.service";
import { isActiveDriver } from "@/features/admin-orders/_services/delivery-options.service";
import { getDriverAvailability } from "@/features/admin-orders/_utils/driver-availability.utils";
import { parseDriverNumber } from "@/features/admin-orders/_utils/driver-number.utils";
import { getPagination } from "@/features/admin-orders/_utils/pagination.utils";
import { Prisma } from "@/generated/prisma/client";
import type { DeliveryAttemptStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { withActiveBan, withoutActiveBan } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import { getChanges, saveAuditEvent } from "@/shared/_services/audit.service";
import { openTrip } from "@/shared/_services/delivery-trip.service";
import type { AuditActor } from "@/shared/_types/admin-activity.types";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AdminDriver,
  AdminDriverAssignment,
  AdminDriverHistoryPage,
  AdminDriverHistoryQuery,
  AdminDriverListItem,
  AdminDriversPage,
  AdminDriversQuery,
  ChangedDriverAvailability,
  CreatedDriver,
  CreateDriverData,
  UpdateAdminDriver,
  UpdatedDriver,
  UpdateDriverAvailability,
} from "../_types/admin-drivers.types";

// Who counts in the statistics and the default list. Suspended ones do, archived ones don't.
// The list and statistics read DriverProfile, so an account without one is never a driver
const drivers = { role: "driver", archivedAt: null } satisfies Prisma.UserWhereInput;

const driverSelect = {
  userId: true,
  number: true,
  isAvailable: true,
  createdAt: true,
  user: {
    select: {
      name: true,
      username: true,
      email: true,
      phoneNumber: true,
      // Only to work out the account status
      banned: true,
      banExpires: true,
      archivedAt: true,
    },
  },
} satisfies Prisma.DriverProfileSelect;

// One driver by user id, whatever the account status. Without a profile or the role it isn't one
const driverWithId = (id: string) =>
  ({ userId: id, user: { role: "driver" } }) satisfies Prisma.DriverProfileWhereInput;

const driverNotFound = () => new ServiceError("not-found", "Driver not found");

const driverDetailsSelect = {
  ...driverSelect,
  updatedAt: true,
  user: { select: { ...driverSelect.user.select, ...accountStateSelect, role: true } },
} satisfies Prisma.DriverProfileSelect;

const assignmentSelect = {
  id: true,
  attemptNumber: true,
  orderId: true,
  order: { select: { number: true } },
  assignedAt: true,
} satisfies Prisma.DeliveryAttemptSelect;

function toAssignment({
  id,
  attemptNumber,
  orderId,
  order,
  assignedAt,
}: Prisma.DeliveryAttemptGetPayload<{ select: typeof assignmentSelect }>): AdminDriverAssignment {
  return {
    attemptId: id,
    attemptNumber,
    orderId,
    orderNumber: order.number,
    assignedAt: assignedAt.toISOString(),
  };
}

// One query for every count of every driver asked for. An attempt counts for the driver who made it,
// by its own status. What happened to the order afterwards changes nothing
async function countAttempts(tx: Prisma.TransactionClient, driverIds: string[]) {
  const groups = await tx.deliveryAttempt.groupBy({
    by: ["driverId", "status"],
    where: { driverId: { in: driverIds } },
    _count: { _all: true },
  });
  const counts = new Map(
    groups.map((group) => [`${group.driverId}:${group.status}`, group._count._all]),
  );
  return (driverId: string, status: DeliveryAttemptStatus) =>
    counts.get(`${driverId}:${status}`) ?? 0;
}

// The list and the details page show the same things the same way
function toDriver(
  { userId, number, isAvailable, createdAt, user }: Prisma.DriverProfileGetPayload<{
    select: typeof driverSelect;
  }>,
  countFor: Awaited<ReturnType<typeof countAttempts>>,
  now: Date,
): AdminDriverListItem {
  const accountStatus = getAccountStatus(user, now.getTime());
  const activeCount = countFor(userId, "ASSIGNED");

  return {
    id: userId,
    number,
    name: user.name,
    username: user.username,
    email: user.email,
    phoneNumber: user.phoneNumber,
    accountStatus,
    availability:
      accountStatus === "ACTIVE"
        ? getDriverAvailability(isAvailable, activeCount)
        : "UNAVAILABLE",
    activeCount,
    deliveredCount: countFor(userId, "DELIVERED"),
    failedCount: countFor(userId, "FAILED"),
    createdAt: createdAt.toISOString(),
  };
}

function statusFilter(status: AccountStatus | undefined, now: Date): Prisma.UserWhereInput {
  if (status === "ARCHIVED") return { role: "driver", archivedAt: { not: null } };
  if (!status) return drivers;
  return { AND: [drivers, status === "ACTIVE" ? withoutActiveBan(now) : withActiveBan(now)] };
}

function searchFilter(search: string): Prisma.DriverProfileWhereInput {
  // % and _ mean "anything" to the database, but here they are normal characters
  const contains = { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const matches: Prisma.DriverProfileWhereInput[] = [
    { user: { name: contains } },
    { user: { username: contains } },
    { user: { email: contains } },
    { user: { phoneNumber: contains } },
  ];

  const number = parseDriverNumber(search);
  if (number !== null) matches.push({ number });

  return { OR: matches };
}

// Returns drivers' contact details, so check requireAdmin before calling it
export async function getAdminDrivers(query: AdminDriversQuery): Promise<AdminDriversPage> {
  const { page, limit, search, status } = query;
  // One time for the whole answer, so a ban that ends now can't count two ways
  const now = new Date();

  const filters: Prisma.DriverProfileWhereInput[] = [{ user: statusFilter(status, now) }];
  if (search) filters.push(searchFilter(search));
  const where: Prisma.DriverProfileWhereInput = { AND: filters };

  // Everything sees the same data, so the rows, the counts and the statistics always fit together
  return prisma.$transaction(
    async (tx) => {
      const total = await tx.driverProfile.count({ where });
      const rows = await tx.driverProfile.findMany({
        where,
        // The number keeps the order fixed when two were added at the same time
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: driverSelect,
      });
      const countFor = await countAttempts(tx, rows.map(({ userId }) => userId));

      const totalDrivers = await tx.driverProfile.count({ where: { user: drivers } });
      // Drivers with nothing in hand. One preparing to leave can take more, but isn't counted
      const availableDrivers = await tx.driverProfile.count({
        where: {
          // isActiveDriver is the assignment's own rule. The second part holds it to this answer's time
          user: { AND: [isActiveDriver(), withoutActiveBan(now)] },
          isAvailable: true,
          attempts: { none: { status: "ASSIGNED" } },
        },
      });
      const suspendedDrivers = await tx.driverProfile.count({
        where: { user: { AND: [drivers, withActiveBan(now)] } },
      });

      return {
        data: rows.map((row) => toDriver(row, countFor, now)),
        pagination: getPagination(page, limit, total),
        statistics: { totalDrivers, availableDrivers, suspendedDrivers },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// Throws if another account already has the email or the username
async function assertNotTaken(email: string, username: string) {
  const taken = await prisma.user.findMany({
    where: { OR: [{ email }, { username }] },
    select: { email: true },
  });
  if (taken.some((user) => user.email === email)) {
    throw new ConflictError("EMAIL_TAKEN", "An account with this email already exists");
  }
  if (taken.length) {
    throw new ConflictError("USERNAME_TAKEN", "This username is already used");
  }
}

// Makes a sign-in account, so check requireAdminMutation before calling it
export async function createDriver(admin: AuditActor, data: CreateDriverData): Promise<CreatedDriver> {
  const { name, email, phoneNumber } = data;
  // The username plugin saves and looks up usernames in lower case
  const username = data.username.toLowerCase();

  await assertNotTaken(email, username);

  // Better Auth's own hashing, so its sign-in can check the password
  const password = await (await auth.$context).password.hash(data.password);
  const id = generateId();

  // The user, the password, the profile and the history are saved together or not at all.
  // Better Auth's createUser saves them one by one, and can't make the profile.
  // No session is made, so the admin stays signed in
  try {
    const profile = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          id,
          name,
          email,
          username,
          displayUsername: data.username,
          phoneNumber,
          role: "driver",
          accounts: {
            create: { id: generateId(), accountId: id, providerId: "credential", password },
          },
          driverProfile: { create: {} },
        },
        select: { driverProfile: { select: { number: true, createdAt: true } } },
      });
      const created = user.driverProfile!;
      await saveAuditEvent(tx, admin, {
        action: "CREATED",
        entity: "DRIVER",
        id,
        name: getDriverCode(created.number),
      });
      return created;
    });

    return {
      id,
      number: profile.number,
      name,
      username,
      email,
      phoneNumber,
      createdAt: profile.createdAt.toISOString(),
    };
  } catch (error) {
    // Someone took the email or the username after the check above. Say which one
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await assertNotTaken(email, username);
    }
    throw error;
  }
}

// Returns a driver's contact details, so check requireAdmin before calling it
export async function getAdminDriver(driverId: string): Promise<AdminDriver> {
  const now = new Date();

  // One moment for everything, so the count of active orders matches the orders listed
  return prisma.$transaction(
    async (tx) => {
      const driver = await tx.driverProfile.findFirst({
        where: driverWithId(driverId),
        select: driverDetailsSelect,
      });
      if (!driver) throw driverNotFound();

      const countFor = await countAttempts(tx, [driverId]);
      const active = await tx.deliveryAttempt.findMany({
        where: { driverId, status: "ASSIGNED" },
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
        select: assignmentSelect,
      });
      // The database allows one at most
      const trip = await tx.deliveryTrip.findFirst({
        where: { driverId, ...openTrip },
        select: { ...tripSummarySelect, createdAt: true, dispatchedAt: true },
      });

      const { version, suspension } = getAccountState(driver.user, now.getTime());

      return {
        ...toDriver(driver, countFor, now),
        version,
        availabilityVersion: driver.updatedAt.toISOString(),
        canManage: driver.user.role === "driver",
        withdrawnCount: countFor(driverId, "CANCELLED"),
        isAvailable: driver.isAvailable,
        archivedAt: driver.user.archivedAt?.toISOString() ?? null,
        suspension,
        activeAssignments: active.map(toAssignment),
        openTrip: trip && {
          ...(await toTripSummary(tx, trip)),
          createdAt: trip.createdAt.toISOString(),
          dispatchedAt: trip.dispatchedAt?.toISOString() ?? null,
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// Whatever changes a driver locks in one order, the profile and then the account, the same as giving
// them an order does. So none of them can wait for each other in a circle.
// Run it in a ReadCommitted transaction, so it sees what was saved while it waited
async function lockDriver(tx: Prisma.TransactionClient, driverId: string) {
  await tx.$queryRaw`SELECT "userId" FROM "DriverProfile" WHERE "userId" = ${driverId} FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${driverId} FOR UPDATE`;

  // Read after the locks, so nothing decided with it can be out of date
  const driver = await tx.driverProfile.findFirst({
    where: driverWithId(driverId),
    select: {
      number: true,
      isAvailable: true,
      updatedAt: true,
      user: { select: { ...accountStateSelect, role: true, name: true, phoneNumber: true } },
    },
  });
  if (!driver) throw driverNotFound();
  return driver;
}

const driverChanged = () =>
  new ConflictError("DRIVER_CHANGED", "The driver was changed by someone else");

const countActiveDeliveries = (tx: Prisma.TransactionClient, driverId: string) =>
  tx.deliveryAttempt.count({ where: { driverId, status: "ASSIGNED" } });

// Only the name and the phone. Deliveries point at the account, and sessions stay open.
// Check requireAdminMutation before calling it
export async function updateAdminDriver(
  admin: AuditActor,
  driverId: string,
  { expected, name, phoneNumber }: UpdateAdminDriver,
): Promise<UpdatedDriver> {
  return prisma.$transaction(
    async (tx) => {
      const driver = await lockDriver(tx, driverId);
      if (driver.user.archivedAt) {
        throw new ConflictError("DRIVER_ARCHIVED", "An archived driver can't be edited");
      }
      if (getAccountState(driver.user).version !== expected.version) throw driverChanged();

      const updated = await tx.user.update({
        // The id was checked above, and the row is locked
        where: { id: driverId },
        data: { name, phoneNumber },
        select: { id: true, name: true, phoneNumber: true, ...accountStateSelect },
      });
      await saveAuditEvent(tx, admin, {
        action: "UPDATED",
        entity: "DRIVER",
        id: driverId,
        name: getDriverCode(driver.number),
        // The history only says that they changed
        changes: getChanges(
          { profileName: driver.user.name, phoneNumber: driver.user.phoneNumber },
          { profileName: updated.name, phoneNumber: updated.phoneNumber },
        ),
      });
      return {
        id: updated.id,
        name: updated.name,
        phoneNumber: updated.phoneNumber,
        ...getAccountState(updated),
      };
    },
    { isolationLevel: "ReadCommitted" },
  );
}

// Suspends, reactivates, archives or restores a driver, and signs them out everywhere. Nothing is
// deleted but the sessions: the profile, the switch and the deliveries stay as they are.
// Check requireAdminMutation before calling it
export async function changeDriverAccount(
  admin: AuditActor,
  driverId: string,
  change: AccountChange,
): Promise<ChangedAccount> {
  return prisma.$transaction(
    async (tx) => {
      // A new sign-in and a new assignment wait here too
      const { number, user } = await lockDriver(tx, driverId);
      if (user.role !== "driver") {
        throw new ConflictError("DRIVER_NOT_MANAGEABLE", "This account can't be managed here");
      }

      // Before anything is written or anyone is signed out: what the admin reviewed must still be true
      const current = getAccountState(user);
      if (!isSameAccount(change.expected, getExpectedAccount(current))) throw driverChanged();
      if (!isAllowedFrom(change.action, current.accountStatus)) {
        throw new ConflictError("DRIVER_INVALID_TRANSITION", "The account status doesn't allow this");
      }
      const stopsWork = change.action === "suspend" || change.action === "archive";
      if (stopsWork && (await countActiveDeliveries(tx, driverId)) > 0) {
        throw new ConflictError("DRIVER_HAS_ACTIVE_DELIVERY", "The driver has a delivery in hand");
      }

      const updated = await tx.user.update({
        where: { id: driverId },
        data: getAccountData(change),
        select: { id: true, ...accountStateSelect },
      });
      // Also when access comes back, so an old cookie or token never works again
      await tx.session.deleteMany({ where: { userId: driverId } });

      const { accountStatus, version } = getAccountState(updated);
      // Without the reason, it can say something private
      await saveAuditEvent(tx, admin, {
        action: accountAuditActions[change.action],
        entity: "DRIVER",
        id: driverId,
        name: getDriverCode(number),
        changes: getChanges({ account: current.accountStatus }, { account: accountStatus }),
      });
      return { id: updated.id, accountStatus, version };
    },
    { isolationLevel: "ReadCommitted" },
  );
}

// The driver's switch, turned by an admin or by the driver. An order already in hand stays with them.
// Check requireAdminMutation before calling it, or requireDriverMutation and pass that driver's own id.
// Without an admin it's the driver's own switch, and that isn't kept in the staff's history
export async function updateDriverAvailability(
  admin: AuditActor | null,
  driverId: string,
  { isAvailable, expected }: UpdateDriverAvailability,
): Promise<ChangedDriverAvailability> {
  return prisma.$transaction(
    async (tx) => {
      const driver = await lockDriver(tx, driverId);
      if (getAccountStatus(driver.user) !== "ACTIVE") {
        throw new ConflictError("DRIVER_NOT_ACTIVE", "Only an active driver's availability can change");
      }
      if (driver.updatedAt.toISOString() !== expected.availabilityVersion) throw driverChanged();

      const updated = await tx.driverProfile.update({
        where: { userId: driverId },
        data: { isAvailable },
        select: { isAvailable: true, updatedAt: true },
      });
      if (admin) {
        await saveAuditEvent(tx, admin, {
          action: "UPDATED",
          entity: "DRIVER",
          id: driverId,
          name: getDriverCode(driver.number),
          changes: getChanges(
            { isAvailable: driver.isAvailable },
            { isAvailable: updated.isAvailable },
          ),
        });
      }
      return {
        id: driverId,
        isAvailable: updated.isAvailable,
        availability: getDriverAvailability(
          updated.isAvailable,
          await countActiveDeliveries(tx, driverId),
        ),
        availabilityVersion: updated.updatedAt.toISOString(),
      };
    },
    { isolationLevel: "ReadCommitted" },
  );
}

// Check requireAdmin before calling it
export async function getAdminDriverHistory(
  driverId: string,
  { page, limit }: AdminDriverHistoryQuery,
): Promise<AdminDriverHistoryPage> {
  return prisma.$transaction(
    async (tx) => {
      const driver = await tx.driverProfile.findFirst({
        where: driverWithId(driverId),
        select: { userId: true },
      });
      if (!driver) throw driverNotFound();

      // Only by who made the attempt. Every status, and every try at the same order
      const where = { driverId };
      const total = await tx.deliveryAttempt.count({ where });
      const attempts = await tx.deliveryAttempt.findMany({
        where,
        // The id keeps the order fixed when two were assigned at the same time
        orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        // Nothing about the customer
        select: {
          ...assignmentSelect,
          status: true,
          completedAt: true,
          failureReason: true,
          resolution: true,
        },
      });

      return {
        data: attempts.map((attempt) => ({
          ...toAssignment(attempt),
          attemptStatus: attempt.status,
          completedAt: attempt.completedAt?.toISOString() ?? null,
          failureReason: attempt.failureReason,
          resolution: attempt.resolution,
        })),
        pagination: getPagination(page, limit, total),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
