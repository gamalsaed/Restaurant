import type { ReactNode } from "react";
import type {
  AccountAction,
  AccountChange,
  AccountStatus,
  AdminCustomer,
  AdminCustomerAddress,
  CustomerProfile,
  CustomerProfileChanges,
} from "@/features/admin-customers/_types/admin-customers.types";
// The restaurant's time zone and currency, the same as an order's page gets
import type { RestaurantFormat } from "../../../orders/[orderId]/_types/order-details.types";

export type CustomerDetailsProps = RestaurantFormat & {
  // From the session the server checked
  userId: string;
  // User.id from the URL, not checked yet
  customerId: string;
};

export type CustomerPersonalInfoProps = RestaurantFormat & {
  customer: AdminCustomer;
};

export type CustomerOrderHistoryProps = CustomerDetailsProps;

export type CustomerAddressesProps = {
  addresses: AdminCustomerAddress[];
};

export type CustomerAccountCardProps = {
  userId: string;
  customer: AdminCustomer;
  // Loads the customer again. undefined when that failed
  onReload: () => Promise<AdminCustomer | undefined>;
  // The list the admin came from
  listHref: string;
};

export type EditCustomerDialogProps = Omit<CustomerAccountCardProps, "listHref"> & {
  // Set when the profile can't be edited, they turn the button off and say why
  disabledProps?: {
    disabled: boolean;
    focusableWhenDisabled: boolean;
    title: string;
    "aria-describedby": string;
  };
};

// What the dialog needs to know about a customer's or a driver's account
export type ReviewableAccount = Pick<
  AdminCustomer,
  "name" | "number" | "accountStatus" | "suspension" | "version" | "canManage"
>;

// The action being confirmed, and the account as the admin is reviewing it
export type AccountReview<Account extends ReviewableAccount = AdminCustomer> = {
  action: AccountAction;
  // Copied when the dialog opened. A background refresh never changes it
  reviewed: Account;
};

export type AccountActionDialogProps = CustomerAccountCardProps & {
  // undefined until an action is picked
  review: AccountReview | undefined;
  // Replaces the reviewed copy, only when the admin asks for the latest one
  onReview: (latest: AdminCustomer) => void;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
};

// Why an action didn't work, each one is a key under "errors"
export type AccountProblem =
  | "invalid"
  | "activeOrders"
  | "notManageable"
  | "failed"
  | "unknown"
  | "stale";

// The drivers' texts use the same keys as the customers', "customer" and "code" too
export type AccountTexts = {
  namespace?: "Admin.Customers.Details.Actions" | "Admin.Drivers.Details.Actions";
  // CUS-001 or DRV-001
  getCode?: (number: number) => string;
};

export type ReviewedAccountDialogProps<Account extends ReviewableAccount> = AccountTexts & {
  account: Account;
  mutation: {
    mutate: (
      change: AccountChange,
      options: {
        onSuccess: (saved: { accountStatus: AccountStatus }) => void;
        onError: (error: Error) => void;
        onSettled: () => void;
      },
    ) => void;
    isPending: boolean;
    isSuccess: boolean;
    error: Error | null;
    reset: () => void;
  };
  // undefined for a failure that changes the page itself
  getProblem: (error: Error) => AccountProblem | undefined;
  review: AccountReview<Account> | undefined;
  onReview: (latest: Account) => void;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  onReload: () => Promise<Account | undefined>;
  onArchived: () => void;
};

export type AccountActionFormProps = AccountReview<ReviewableAccount> & AccountTexts & {
  // Already translated
  error?: string;
  isPending: boolean;
  // The account changed since it was copied, so it has to be reviewed again
  isStale: boolean;
  // We don't know whether it was saved, so look before sending again
  needsCheck: boolean;
  isReloading: boolean;
  onConfirm: (change: AccountChange) => void;
  onReload: () => void;
};

export type EditCustomerFormProps = {
  // The values the form starts with
  profile: CustomerProfile;
  email: string;
  isSaving: boolean;
  // The customer changed since the form opened, so it can't be saved
  isStale: boolean;
  onSave: (changes: CustomerProfileChanges) => void;
  onCancel: () => void;
  children: ReactNode;
};
