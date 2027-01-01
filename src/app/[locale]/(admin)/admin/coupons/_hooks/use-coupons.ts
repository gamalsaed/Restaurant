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
import type { AdminCoupon, CouponChanges, CreateCouponData } from "@/shared/_types/admin-coupons.types";
import { addCoupon, changeCoupon, fetchCoupons } from "../_services/coupons-client.service";

export const couponsOptions = (userId: string) =>
  queryOptions({
    // hideDataOnAccessError needs it to start with "admin" and the userId
    queryKey: ["admin", userId, "coupons"],
    queryFn: (context) => hideDataOnAccessError(context, userId, fetchCoupons(context.signal)),
    retry: shouldRetry,
  });

export const useCoupons = (userId: string) => useQuery(couponsOptions(userId));

// Without an opened coupon it adds a new one
export type CouponSave =
  | { opened?: undefined; data: CreateCouponData }
  | { opened: AdminCoupon; data: CouponChanges };

export const saveCouponOptions = (client: QueryClient, userId: string) => {
  const mutationKey = ["admin", userId, "save-coupon"];

  return mutationOptions({
    mutationKey,
    mutationFn: (save: CouponSave) =>
      hideDataOnAccessError(
        { client, queryKey: mutationKey },
        userId,
        save.opened ? changeCoupon(save.opened, save.data) : addCoupon(save.data),
      ),
    // Fail right away without internet, instead of waiting and saving later by surprise
    networkMode: "always",
    // After a failure too, the answer may be lost after the save
    onSettled: () => {
      void client.invalidateQueries({ queryKey: couponsOptions(userId).queryKey });
    },
  });
};

export const useSaveCoupon = (userId: string) =>
  useMutation(saveCouponOptions(useQueryClient(), userId));
