import "server-only";

import { generateId } from "better-auth";
import { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api-error";
import { activeWithRole, isAccountBlocked, isStaffRole, staffRoles } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import type { AuditActor } from "../_types/admin-activity.types";
import type { CreateStaffData, StaffMember, UpdateStaffData } from "../_types/admin-staff.types";
import { ConflictError, ServiceError } from "../_utils/service-error.utils";
import { getChanges, saveAuditEvent } from "./audit.service";

// Check requireAdmin("staff.manage") before calling any of these. The owner must come from it too

const staffSelect = {
  id: true,
  name: true,
  email: true,
  phoneNumber: true,
  role: true,
  banned: true,
  banExpires: true,
  archivedAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

function toStaffMember(user: Prisma.UserGetPayload<{ select: typeof staffSelect }>): StaffMember {
  const { id, name, email, phoneNumber, role, updatedAt } = user;
  // Customers and drivers have pages of their own, here they don't exist
  if (!isStaffRole(role)) throw new ServiceError("not-found", "Staff member not found");
  return {
    id,
    name,
    email,
    phoneNumber,
    role,
    isActive: !isAccountBlocked(user),
    version: updatedAt.toISOString(),
  };
}

// Names and phones are only compared, the history doesn't keep them
const getAuditValues = ({ name, phoneNumber, role, isActive }: StaffMember) => ({
  profileName: name,
  phoneNumber,
  role,
  account: isActive ? "ACTIVE" : "SUSPENDED",
});

export async function getStaff(): Promise<StaffMember[]> {
  const rows = await prisma.user.findMany({
    where: { role: { in: [...staffRoles] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: staffSelect,
  });
  return rows.map(toStaffMember);
}

// Holds the accounts until the change is saved, then checks again that who asks is still an owner.
// They can't change their own access either, so after any change at least they are left as an owner:
// two owners who stop each other at the same moment wait here, and only the first one succeeds.
// Always in the order of the ids, so two changes never wait for each other in a circle.
// NO KEY, so a new order that saves a notification for them doesn't have to wait.
// Run it in a ReadCommitted transaction, so it sees what was saved while it waited
async function lockAsOwner(tx: Prisma.TransactionClient, ownerId: string, staffId = ownerId) {
  await tx.$queryRaw`
    SELECT "id" FROM "user" WHERE "id" IN (${ownerId}, ${staffId}) ORDER BY "id" FOR NO KEY UPDATE`;
  if ((await tx.user.count({ where: { id: ownerId, ...activeWithRole("admin") } })) === 0) {
    throw new ApiError(403, "Forbidden");
  }
}

// Without a password: nobody can sign in until its email's owner makes one from "forgot password".
// Nothing is sent from here
export async function createStaff(owner: AuditActor, data: CreateStaffData): Promise<StaffMember> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await lockAsOwner(tx, owner.id);
        const member = toStaffMember(
          await tx.user.create({ data: { id: generateId(), ...data }, select: staffSelect }),
        );
        await saveAuditEvent(tx, owner, {
          action: "CREATED",
          entity: "STAFF",
          id: member.id,
          name: member.name,
          changes: getChanges(null, getAuditValues(member)),
        });
        return member;
      },
      { isolationLevel: "ReadCommitted" },
    );
  } catch (error) {
    // Customers and drivers count too, an account is never turned into a staff one
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("EMAIL_TAKEN", "An account with this email already exists");
    }
    throw error;
  }
}

export async function updateStaff(
  owner: AuditActor,
  staffId: string,
  { expected, isActive, ...details }: UpdateStaffData,
): Promise<StaffMember> {
  return prisma.$transaction(
    async (tx) => {
      await lockAsOwner(tx, owner.id, staffId);
      const user = await tx.user.findUnique({ where: { id: staffId }, select: staffSelect });
      if (!user) throw new ServiceError("not-found", "Staff member not found");
      const current = toStaffMember(user);
      if (current.version !== expected.version) {
        throw new ConflictError("STAFF_CHANGED", "The account was changed by someone else");
      }

      const changesStatus = isActive !== undefined && isActive !== current.isActive;
      const changesAccess =
        changesStatus || (details.role !== undefined && details.role !== current.role);
      if (changesAccess && staffId === owner.id) {
        throw new ConflictError("STAFF_OWN_ACCESS", "You can't change your own access");
      }
      // An old account can have a driver profile from when one could have two roles
      if (
        isActive === false &&
        (await tx.deliveryAttempt.count({ where: { driverId: staffId, status: "ASSIGNED" } })) > 0
      ) {
        throw new ConflictError("DRIVER_HAS_ACTIVE_DELIVERY", "The account has a delivery in hand");
      }

      const updated = await tx.user.update({
        where: { id: staffId },
        data: {
          ...details,
          ...(isActive !== undefined && { banned: !isActive, banReason: null, banExpires: null }),
          ...(isActive && { archivedAt: null }),
        },
        select: staffSelect,
      });
      // Also when access comes back, so an old cookie or token never works again
      if (changesAccess) await tx.session.deleteMany({ where: { userId: staffId } });
      const member = toStaffMember(updated);
      await saveAuditEvent(tx, owner, {
        action: !changesStatus ? "UPDATED" : isActive ? "REACTIVATED" : "SUSPENDED",
        entity: "STAFF",
        id: staffId,
        name: member.name,
        changes: getChanges(getAuditValues(current), getAuditValues(member)),
      });
      return member;
    },
    { isolationLevel: "ReadCommitted" },
  );
}
