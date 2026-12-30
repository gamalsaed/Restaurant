import type { z } from "zod";
import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { Address } from "@/shared/_types/address.types";
import type {
  accountStatuses,
  adminCustomerOrdersQuerySchema,
  adminCustomersQuerySchema,
  updateAdminCustomerSchema,
} from "../_schemas/admin-customers.schema";

// Types only, so client components can import this file

export type AdminCustomersQuery = z.output<typeof adminCustomersQuerySchema>;

export type AccountStatus = (typeof accountStatuses)[number];

export type AdminCustomerListItem = {
  id: string;
  // Shown as CUS-001
  number: number;
  name: string;
  email: string;
  phoneNumber: string | null;
  accountStatus: AccountStatus;
  // Every order ever placed, whatever its status
  ordersCount: number;
  // ISO date in UTC, null without orders
  lastOrderAt: string | null;
  // ISO date in UTC
  createdAt: string;
};

// All customers, whatever the search, filter and page
export type AdminCustomerStatistics = {
  totalCustomers: number;
  activeCustomers: number;
  suspendedCustomers: number;
};

export type AdminCustomersPage = {
  data: AdminCustomerListItem[];
  pagination: Pagination;
  statistics: AdminCustomerStatistics;
};

export type AdminCustomersResponse = AdminCustomersPage & { success: true };

export type AdminCustomersErrorResponse = {
  error: string;
  // Only with a 400: what is wrong with each query parameter
  fields?: Partial<Record<keyof AdminCustomersQuery, string[]>>;
};

export type AdminCustomerAddress = Pick<
  Address,
  | "id"
  | "label"
  | "formattedAddress"
  | "buildingNumber"
  | "floor"
  | "apartment"
  | "landmark"
  | "deliveryNotes"
>;

export type AdminCustomer = Pick<
  AdminCustomerListItem,
  "id" | "number" | "name" | "email" | "phoneNumber" | "accountStatus" | "createdAt"
> & {
  // Oldest first, the same order the customer sees
  addresses: AdminCustomerAddress[];
  // The ban that is running now, also kept while archived. null when there is none
  suspension: { reason: string | null; until: string | null } | null;
  // ISO date in UTC, null unless archived
  archivedAt: string | null;
  // Worked out by the server. False for admins, drivers and the signed-in admin
  canManage: boolean;
  // updatedAt as an ISO date. Actions send it back, so they can't act on an old copy
  version: string;
};

export type AccountAction = "suspend" | "reactivate" | "archive" | "restore";

// The account as the admin reviewed it before confirming
export type ExpectedAccount = {
  version: string;
  status: AccountStatus;
  isSuspended: boolean;
};

export type AccountChange = { expected: ExpectedAccount } & (
  | { action: "suspend"; reason: string }
  | { action: Exclude<AccountAction, "suspend"> }
);

// The status and version after the change, as the server saved them
export type ChangedAccount = Pick<AdminCustomer, "id" | "accountStatus" | "version">;

export type AdminCustomerAccountResponse = { success: true; data: ChangedAccount };

export type AdminCustomerResponse = { success: true; data: AdminCustomer };

export type AdminCustomerOrdersQuery = z.output<typeof adminCustomerOrdersQuerySchema>;

export type AdminCustomerOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  // ISO date in UTC
  createdAt: string;
};

export type AdminCustomerOrdersPage = {
  data: AdminCustomerOrder[];
  pagination: Pagination;
};

export type AdminCustomerOrdersResponse = AdminCustomerOrdersPage & { success: true };

// The only two things an admin can change
export type CustomerProfile = Pick<AdminCustomer, "name" | "phoneNumber">;

export type CustomerProfileChanges = { name?: string; phoneNumber?: string };

export type UpdateAdminCustomerRequest = CustomerProfileChanges & { expected: CustomerProfile };

export type UpdateAdminCustomer = z.output<typeof updateAdminCustomerSchema>;

// With the account's state, so the new version is never cached next to an old status
export type UpdatedCustomer = Pick<
  AdminCustomer,
  "id" | "name" | "phoneNumber" | "version" | "accountStatus" | "suspension"
>;

export type AdminCustomerUpdateResponse = { success: true; data: UpdatedCustomer };
