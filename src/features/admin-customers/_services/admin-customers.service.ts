import "server-only";

import { getPagination } from "@/features/admin-orders/_utils/pagination.utils";
import type { Prisma } from "@/generated/prisma/client";
import { isAccountBlocked, withActiveBan, withoutActiveBan } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import { getCustomerAddresses } from "@/shared/_services/address.service";
import { getChanges, saveAuditEvent } from "@/shared/_services/audit.service";
import type { AuditActor } from "@/shared/_types/admin-activity.types";
import { ConflictError, ServiceError } from "@/shared/_utils/service-error.utils";
import type {
  AccountChange,
  AccountStatus,
  AdminCustomer,
  AdminCustomerListItem,
  AdminCustomerOrdersPage,
  AdminCustomerOrdersQuery,
  AdminCustomersPage,
  AdminCustomersQuery,
  ChangedAccount,
  UpdateAdminCustomer,
  UpdatedCustomer,
} from "../_types/admin-customers.types";
import { getCustomerCode, getExpectedAccount, isAllowedFrom, isSameAccount } from "../_utils/customer.utils";

// The one rule for who customer management covers: the customer role, and no part in deliveries.
// An account with a driver profile is left out of every list, page and action, whatever its role
const isCustomer = { role: "user", driverProfile: { is: null } } satisfies Prisma.UserWhereInput;

// Who counts in the statistics and the default list. Suspended ones do, archived ones don't
const customers = { ...isCustomer, archivedAt: null } satisfies Prisma.UserWhereInput;

// Any customer, archived ones too. An admin's or a driver's id finds nothing
const customerWithId = (id: string) => ({ id, ...isCustomer }) satisfies Prisma.UserWhereInput;

// Only customers can be changed, never the admin's own account
const canManage = (account: { id: string; role: string | null }, adminId: string) =>
  account.role === "user" && account.id !== adminId;

const customerNotFound = () => new ServiceError("not-found", "Customer not found");

const profileSelect = {
  id: true,
  number: true,
  name: true,
  email: true,
  phoneNumber: true,
  createdAt: true,
  // Only to work out the account status
  banned: true,
  banExpires: true,
  archivedAt: true,
} satisfies Prisma.UserSelect;

// What an account action is checked against
export const accountStateSelect = {
  banned: true,
  banReason: true,
  banExpires: true,
  archivedAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

const customerSelect = {
  ...profileSelect,
  _count: { select: { orders: true } },
} satisfies Prisma.UserSelect;

type AccountState = Parameters<typeof isAccountBlocked>[0];

// A ban that is running now, whether or not the account is also archived
const isSuspended = (account: AccountState, now?: number) =>
  isAccountBlocked({ ...account, archivedAt: null }, now);

export function getAccountStatus(account: AccountState, now?: number): AccountStatus {
  if (account.archivedAt) return "ARCHIVED";
  return isSuspended(account, now) ? "SUSPENDED" : "ACTIVE";
}

// The status, the running ban and the version, all as of the same moment
export function getAccountState(
  account: Prisma.UserGetPayload<{ select: typeof accountStateSelect }>,
  now = Date.now(),
) {
  return {
    version: account.updatedAt.toISOString(),
    accountStatus: getAccountStatus(account, now),
    suspension: isSuspended(account, now)
      ? { reason: account.banReason, until: account.banExpires?.toISOString() ?? null }
      : null,
  };
}

function statusFilter(status: AccountStatus | undefined, now: Date): Prisma.UserWhereInput {
  if (status === "ARCHIVED") return { ...isCustomer, archivedAt: { not: null } };
  if (!status) return customers;
  return { AND: [customers, status === "ACTIVE" ? withoutActiveBan(now) : withActiveBan(now)] };
}

function searchFilter(search: string): Prisma.UserWhereInput {
  // % and _ mean "anything" to the database, but here they are normal characters
  const contains = { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  return { OR: [{ name: contains }, { email: contains }, { phoneNumber: contains }] };
}

// Returns every customer's contact details, so check requireAdmin before calling it
export async function getAdminCustomers(query: AdminCustomersQuery): Promise<AdminCustomersPage> {
  const { page, limit, search, status } = query;
  // One time for the whole answer, so a ban that ends now can't count two ways
  const now = new Date();

  const filters = [statusFilter(status, now)];
  if (search) filters.push(searchFilter(search));
  const where: Prisma.UserWhereInput = { AND: filters };

  // Everything sees the same data, so the rows, the total and the statistics always fit together
  return prisma.$transaction(
    async (tx) => {
      const total = await tx.user.count({ where });
      const rows = await tx.user.findMany({
        where,
        // The number keeps the order fixed when two signed up at the same time
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: customerSelect,
      });
      // One date per customer on this page, without reading their orders
      const latestOrders = await tx.order.groupBy({
        by: ["customerId"],
        where: { customerId: { in: rows.map(({ id }) => id) } },
        _max: { createdAt: true },
      });
      const totalCustomers = await tx.user.count({ where: customers });
      const suspendedCustomers = await tx.user.count({
        where: { AND: [customers, withActiveBan(now)] },
      });

      const lastOrderAt = new Map(
        latestOrders.map(({ customerId, _max }) => [customerId, _max.createdAt]),
      );

      return {
        data: rows.map((row): AdminCustomerListItem => ({
          id: row.id,
          number: row.number,
          name: row.name,
          email: row.email,
          phoneNumber: row.phoneNumber,
          accountStatus: getAccountStatus(row, now.getTime()),
          ordersCount: row._count.orders,
          lastOrderAt: lastOrderAt.get(row.id)?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
        pagination: getPagination(page, limit, total),
        statistics: {
          totalCustomers,
          activeCustomers: totalCustomers - suspendedCustomers,
          suspendedCustomers,
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// Returns a customer's contact details and addresses, so check requireAdmin before calling it
export async function getAdminCustomer(
  adminId: string,
  customerId: string,
): Promise<AdminCustomer> {
  const customer = await prisma.user.findFirst({
    where: customerWithId(customerId),
    select: { ...profileSelect, ...accountStateSelect, role: true },
  });
  if (!customer) throw customerNotFound();

  // Only after we know this is a customer the admin may open
  const addresses = await getCustomerAddresses(customerId, "oldest");

  return {
    id: customer.id,
    number: customer.number,
    name: customer.name,
    email: customer.email,
    phoneNumber: customer.phoneNumber,
    ...getAccountState(customer),
    createdAt: customer.createdAt.toISOString(),
    archivedAt: customer.archivedAt?.toISOString() ?? null,
    canManage: canManage(customer, adminId),
    // Listed one by one, so the map position and the fee stay out
    addresses: addresses.map((address) => ({
      id: address.id,
      label: address.label,
      formattedAddress: address.formattedAddress,
      buildingNumber: address.buildingNumber,
      floor: address.floor,
      apartment: address.apartment,
      landmark: address.landmark,
      deliveryNotes: address.deliveryNotes,
    })),
  };
}

// Returns a customer's orders, so check requireAdmin before calling it
export async function getAdminCustomerOrders(
  customerId: string,
  { page, limit }: AdminCustomerOrdersQuery,
): Promise<AdminCustomerOrdersPage> {
  return prisma.$transaction(
    async (tx) => {
      const customer = await tx.user.findFirst({
        where: customerWithId(customerId),
        select: { id: true },
      });
      if (!customer) throw customerNotFound();

      // Only by the order's owner. Names and phones can be shared or changed
      const where = { customerId };
      const total = await tx.order.count({ where });
      const orders = await tx.order.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: { id: true, number: true, status: true, createdAt: true },
      });

      return {
        data: orders.map((order) => ({ ...order, createdAt: order.createdAt.toISOString() })),
        pagination: getPagination(page, limit, total),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

// Changes a customer's own profile and nothing else. Orders keep the name and phone they were placed with.
// Check requireAdminMutation before calling it, and pass that admin
export async function updateAdminCustomer(
  admin: AuditActor,
  customerId: string,
  { expected, name, phoneNumber }: UpdateAdminCustomer,
): Promise<UpdatedCustomer> {
  const [updated] = await prisma.$transaction(
    async (tx) => {
      // The driver profile is in another table, so hold the row while the whole "where" is checked
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${customerId} FOR UPDATE`;

      const rows = await tx.user.updateManyAndReturn({
        where: {
          id: customerId,
          ...customers,
          NOT: { id: admin.id },
          name: expected.name,
          phoneNumber: expected.phoneNumber,
        },
        data: { name, phoneNumber },
        select: { id: true, number: true, name: true, phoneNumber: true, ...accountStateSelect },
      });
      for (const row of rows) {
        await saveAuditEvent(tx, admin, {
          action: "UPDATED",
          entity: "CUSTOMER",
          id: row.id,
          name: getCustomerCode(row.number),
          // The history only says that they changed
          changes: getChanges(
            { profileName: expected.name, phoneNumber: expected.phoneNumber },
            { profileName: row.name, phoneNumber: row.phoneNumber },
          ),
        });
      }
      return rows;
    },
    // Has to see what was saved while we waited for the row
    { isolationLevel: "ReadCommitted" },
  );
  if (updated) {
    return {
      id: updated.id,
      name: updated.name,
      phoneNumber: updated.phoneNumber,
      ...getAccountState(updated),
    };
  }

  // Nothing was saved, find out why
  const customer = await prisma.user.findFirst({
    where: { id: customerId, ...customers },
    select: { id: true, role: true },
  });
  if (!customer) throw customerNotFound();
  if (!canManage(customer, admin.id)) {
    throw new ConflictError("CUSTOMER_NOT_EDITABLE", "This account can't be edited here");
  }
  throw new ConflictError("CUSTOMER_CHANGED", "The customer was changed by someone else");
}

// An order that still needs work. A failed delivery does until the admin closes it
const activeOrder = {
  OR: [
    { status: { in: ["PENDING", "IN_PROGRESS", "OUT_FOR_DELIVERY"] } },
    { status: "FAILED_DELIVERY", attempts: { none: { resolution: "CLOSED" } } },
  ],
} satisfies Prisma.OrderWhereInput;

// Archiving and restoring leave the ban as it is, so a restored account comes back as it was
export function getAccountData(change: AccountChange): Prisma.UserUpdateInput {
  switch (change.action) {
    case "suspend":
      return { banned: true, banReason: change.reason, banExpires: null };
    case "reactivate":
      return { banned: false, banReason: null, banExpires: null };
    case "archive":
      return { archivedAt: new Date() };
    case "restore":
      return { archivedAt: null };
  }
}

export const accountAuditActions = {
  suspend: "SUSPENDED",
  reactivate: "REACTIVATED",
  archive: "ARCHIVED",
  restore: "RESTORED",
} as const;

// Suspends, reactivates, archives or restores a customer, and signs them out everywhere.
// Nothing is deleted but the sessions. Check requireAdminMutation before calling it, and pass that admin
export async function changeCustomerAccount(
  admin: AuditActor,
  customerId: string,
  change: AccountChange,
): Promise<ChangedAccount> {
  return prisma.$transaction(
    async (tx) => {
      // Other changes to this account, a new sign-in and a new order all wait until this one is saved
      await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${customerId} FOR UPDATE`;

      // Read after the lock, so nothing below can be out of date
      const customer = await tx.user.findFirst({
        where: customerWithId(customerId),
        select: { id: true, number: true, role: true, ...accountStateSelect },
      });
      if (!customer) throw customerNotFound();
      if (!canManage(customer, admin.id)) {
        throw new ConflictError("CUSTOMER_NOT_EDITABLE", "This account can't be managed here");
      }

      // Before anything is written or anyone is signed out: what the admin reviewed must still be true
      const current = getAccountState(customer);
      if (!isSameAccount(change.expected, getExpectedAccount(current))) {
        throw new ConflictError("CUSTOMER_CHANGED", "The customer was changed by someone else");
      }
      if (!isAllowedFrom(change.action, current.accountStatus)) {
        throw new ConflictError("CUSTOMER_INVALID_TRANSITION", "The account status doesn't allow this");
      }
      if (
        change.action === "archive" &&
        (await tx.order.count({ where: { customerId, ...activeOrder } })) > 0
      ) {
        throw new ConflictError("CUSTOMER_HAS_ACTIVE_ORDERS", "The customer has active orders");
      }

      const updated = await tx.user.update({
        // The id was checked above, and the row is locked
        where: { id: customerId },
        data: getAccountData(change),
        select: { id: true, ...accountStateSelect },
      });
      // Also when access comes back, so an old cookie or token never works again
      await tx.session.deleteMany({ where: { userId: customerId } });

      const { accountStatus, version } = getAccountState(updated);
      // Without the reason, it can say something private
      await saveAuditEvent(tx, admin, {
        action: accountAuditActions[change.action],
        entity: "CUSTOMER",
        id: customerId,
        name: getCustomerCode(customer.number),
        changes: getChanges({ account: current.accountStatus }, { account: accountStatus }),
      });
      return { id: updated.id, accountStatus, version };
    },
    // Each read has to see what was saved before the lock was ours
    { isolationLevel: "ReadCommitted" },
  );
}
