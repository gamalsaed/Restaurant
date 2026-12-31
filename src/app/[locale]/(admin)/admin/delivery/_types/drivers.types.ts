import type { ReactNode } from "react";
import type { UseFormSetError } from "react-hook-form";
import type { z } from "zod";
import type { buildDriverFormSchema } from "@/features/admin-drivers/_schemas/admin-drivers.schema";
import type { useDriversFilters } from "@/features/admin-drivers/_hooks/use-drivers-filters";
import type {
  AdminDriverListItem,
  AdminDriverStatistics,
} from "@/features/admin-drivers/_types/admin-drivers.types";
import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";

export type DriversManagementProps = {
  // From the session the server checked
  userId: string;
  // The restaurant's, for today's date
  timeZone: string;
};

export type DriverStatisticsProps = {
  // undefined until they load
  statistics: AdminDriverStatistics | undefined;
  isError: boolean;
  timeZone: string;
};

export type DriversTableProps = {
  // undefined until they load
  drivers: AdminDriverListItem[] | undefined;
  pagination: Pagination | undefined;
  onPageChange: ReturnType<typeof useDriversFilters>["setPage"];
  // For the message of an empty list
  filters: ReturnType<typeof useDriversFilters>["filters"];
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
};

export type DriverFormValues = z.input<ReturnType<typeof buildDriverFormSchema>>;

export type CreateDriverDialogProps = {
  // From the session the server checked
  userId: string;
};

export type CreateDriverFormProps = {
  isSaving: boolean;
  // setError puts the server's answer under the field it is about
  onSave: (values: DriverFormValues, setError: UseFormSetError<DriverFormValues>) => void;
  onCancel: () => void;
  children: ReactNode;
};
