import type { z } from "zod";
import type {
  AccountStatus,
  AdminCustomer,
  AdminCustomerAccountResponse,
} from "@/features/admin-customers/_types/admin-customers.types";
import type { DeliveryTripSummary } from "@/features/admin-orders/_types/admin-delivery-trips.types";
import type { DriverAvailability } from "@/features/admin-orders/_types/admin-order-drivers.types";
import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";
import type {
  DeliveryAttemptStatus,
  DeliveryFailureReason,
  FailureResolution,
} from "@/generated/prisma/enums";
import type { DriverAccountConflictCode } from "@/shared/_utils/service-error.utils";
import type {
  adminDriverHistoryQuerySchema,
  adminDriversQuerySchema,
  createDriverSchema,
  driverAvailabilitySchema,
  updateDriverSchema,
} from "../_schemas/admin-drivers.schema";

// Types only, so client components can import this file

export type AdminDriversQuery = z.output<typeof adminDriversQuerySchema>;

export type AdminDriverListItem = {
  // The driver's user id
  id: string;
  // Shown as DRV-001
  number: number;
  name: string;
  // null on accounts made without one
  username: string | null;
  email: string;
  phoneNumber: string | null;
  accountStatus: AccountStatus;
  // Whether they can take an order now. Always "UNAVAILABLE" when the account isn't active
  availability: DriverAvailability;
  // Delivery attempts over all time. Withdrawn ones are in none of the three
  activeCount: number;
  deliveredCount: number;
  failedCount: number;
  // When they became a driver, ISO date in UTC
  createdAt: string;
};

// All drivers except archived ones, whatever the search, filter and page
export type AdminDriverStatistics = {
  totalDrivers: number;
  availableDrivers: number;
  suspendedDrivers: number;
};

export type AdminDriversPage = {
  data: AdminDriverListItem[];
  pagination: Pagination;
  statistics: AdminDriverStatistics;
};

export type AdminDriversResponse = AdminDriversPage & { success: true };

export type AdminDriversErrorResponse = {
  error: string;
  // Only with a 400: what is wrong with each query parameter
  fields?: Partial<Record<keyof AdminDriversQuery, string[]>>;
};

// What the server saves. The form's confirmPassword is not part of it
export type CreateDriverRequest = z.input<typeof createDriverSchema>;
export type CreateDriverData = z.output<typeof createDriverSchema>;

// Never the password
export type CreatedDriver = {
  id: string;
  number: number;
  name: string;
  username: string;
  email: string;
  phoneNumber: string;
  createdAt: string;
};

export type CreateDriverResponse = { success: true; data: CreatedDriver };

export type CreateDriverErrorResponse = {
  error: string;
  // Only with a 400: what is wrong with each field
  fields?: Partial<Record<keyof CreateDriverData, string[]>>;
  // Only with a 409
  code?: DriverAccountConflictCode;
};

// An order the driver has in hand now
export type AdminDriverAssignment = {
  attemptId: string;
  // Which try it is for this order, 1 is the first
  attemptNumber: number;
  orderId: string;
  // Shown as #1042
  orderNumber: number;
  // ISO date in UTC
  assignedAt: string;
};

export type AdminDriver = AdminDriverListItem & {
  // Assignments that were withdrawn. With the other three counts it makes every attempt
  withdrawnCount: number;
  // The driver's own switch. "availability" also looks at the account and the orders in hand
  isAvailable: boolean;
  // ISO date in UTC, null unless archived
  archivedAt: string | null;
  // The ban that is running now, also kept while archived. null when there is none
  suspension: AdminCustomer["suspension"];
  // Every one, whatever history page is open
  activeAssignments: AdminDriverAssignment[];
  // The trip that hasn't ended, whatever the switch says. null when there is none
  openTrip: (DeliveryTripSummary & { createdAt: string; dispatchedAt: string | null }) | null;
  // The account's updatedAt as an ISO date. Edits and account actions send it back, so they can't
  // act on an old copy
  version: string;
  // The same for the switch, from the driver profile's updatedAt
  availabilityVersion: string;
  // False for an account that is also an admin, its account can't be managed here
  canManage: boolean;
};

export type AdminDriverResponse = { success: true; data: AdminDriver };

export type AdminDriverHistoryQuery = z.output<typeof adminDriverHistoryQuerySchema>;

// One try at delivering one order. An order that was tried twice shows twice
export type AdminDriverAttempt = AdminDriverAssignment & {
  attemptStatus: DeliveryAttemptStatus;
  // ISO date in UTC, null while it is still going
  completedAt: string | null;
  failureReason: DeliveryFailureReason | null;
  // What was done about a failure
  resolution: FailureResolution | null;
};

export type AdminDriverHistoryPage = {
  data: AdminDriverAttempt[];
  pagination: Pagination;
};

export type AdminDriverHistoryResponse = AdminDriverHistoryPage & { success: true };

export type UpdateAdminDriverRequest = z.input<typeof updateDriverSchema>;
export type UpdateAdminDriver = z.output<typeof updateDriverSchema>;

// With the account's state, so the new version is never cached next to an old status
export type UpdatedDriver = Pick<
  AdminDriver,
  "id" | "name" | "phoneNumber" | "version" | "accountStatus" | "suspension"
>;

export type AdminDriverUpdateResponse = { success: true; data: UpdatedDriver };

// Account actions answer the same way for drivers and customers
export type AdminDriverAccountResponse = AdminCustomerAccountResponse;

export type UpdateDriverAvailability = z.output<typeof driverAvailabilitySchema>;

export type ChangedDriverAvailability = Pick<
  AdminDriver,
  "id" | "isAvailable" | "availability" | "availabilityVersion"
>;

export type AdminDriverAvailabilityResponse = { success: true; data: ChangedDriverAvailability };
