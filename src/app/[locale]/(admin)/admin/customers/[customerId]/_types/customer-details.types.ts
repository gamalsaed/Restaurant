import type { ReactNode } from "react";
import type {
  AccountAction,
  AccountChange,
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

export type CustomerAccountNoticeProps = RestaurantFormat & {
  customer: AdminCustomer;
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

// The action being confirmed, and the account as the admin is reviewing it
export type AccountReview = {
  action: AccountAction;
  // Copied when the dialog opened. A background refresh never changes it
  reviewed: AdminCustomer;
};

export type AccountActionDialogProps = CustomerAccountCardProps & {
  // undefined until an action is picked
  review: AccountReview | undefined;
  // Replaces the reviewed copy, only when the admin asks for the latest one
  onReview: (latest: AdminCustomer) => void;
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
};

export type AccountActionFormProps = AccountReview & {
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

export type CustomerProblemProps = {
  // From the API. undefined when the network failed
  status: unknown;
  onRetry: () => void;
};
