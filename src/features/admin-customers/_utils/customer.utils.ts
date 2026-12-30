import type {
  AccountAction,
  AccountStatus,
  AdminCustomer,
  ExpectedAccount,
} from "../_types/admin-customers.types";

// What people see instead of the database id: CUS-001, CUS-1000
export const getCustomerCode = (number: number) => `CUS-${String(number).padStart(3, "0")}`;

// What the form changed, trimmed the way the server saves it. A field left alone is left out
export function getProfileChanges(
  values: { name: string; phoneNumber: string },
  saved: { name: string; phoneNumber: string | null },
) {
  const name = values.name.trim();
  const phoneNumber = values.phoneNumber.trim();
  return {
    ...(name !== saved.name.trim() && { name }),
    ...(phoneNumber !== (saved.phoneNumber ?? "").trim() && { phoneNumber }),
  };
}

export const getExpectedAccount = ({
  version,
  accountStatus,
  suspension,
}: Pick<AdminCustomer, "version" | "accountStatus" | "suspension">): ExpectedAccount => ({
  version,
  status: accountStatus,
  isSuspended: suspension !== null,
});

export const isSameAccount = (a: ExpectedAccount, b: ExpectedAccount) =>
  a.version === b.version && a.status === b.status && a.isSuspended === b.isSuspended;

// Which statuses each account action can start from. The server checks it, the page uses it for its buttons
const actionStarts: Record<AccountAction, AccountStatus[]> = {
  suspend: ["ACTIVE"],
  reactivate: ["SUSPENDED"],
  archive: ["ACTIVE", "SUSPENDED"],
  restore: ["ARCHIVED"],
};

export const isAllowedFrom = (action: AccountAction, status: AccountStatus) =>
  actionStarts[action].includes(status);

export const canChangeAccount = (
  action: AccountAction,
  { accountStatus, canManage }: { accountStatus: AccountStatus; canManage: boolean },
) => canManage && isAllowedFrom(action, accountStatus);
