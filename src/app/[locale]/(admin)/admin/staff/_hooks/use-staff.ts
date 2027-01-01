import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { CreateStaffData, StaffChanges, StaffMember } from "@/shared/_types/admin-staff.types";
import { addStaff, changeStaff, fetchStaff } from "../_services/staff-client.service";

export const staffOptions = (userId: string) =>
  queryOptions({
    // hideDataOnAccessError needs it to start with "admin" and the userId
    queryKey: ["admin", userId, "staff"],
    queryFn: (context) => hideDataOnAccessError(context, userId, fetchStaff(context.signal)),
    retry: shouldRetry,
  });

export const useStaff = (userId: string) => useQuery(staffOptions(userId));

// Without an opened account it adds a new one
export type StaffSave =
  | { opened?: undefined; data: CreateStaffData }
  | { opened: StaffMember; data: StaffChanges };

export const saveStaffOptions = (client: QueryClient, userId: string) => {
  const mutationKey = ["admin", userId, "save-staff"];

  return mutationOptions({
    mutationKey,
    mutationFn: (save: StaffSave) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        save.opened ? changeStaff(save.opened, save.data) : addStaff(save.data),
      ),
    // Fail right away without internet, instead of waiting and saving later by surprise
    networkMode: "always",
    // After a failure too, the answer may be lost after the save
    onSettled: () => {
      void client.invalidateQueries({ queryKey: staffOptions(userId).queryKey });
    },
  });
};

export const useSaveStaff = (userId: string) =>
  useMutation(saveStaffOptions(useQueryClient(), userId));
