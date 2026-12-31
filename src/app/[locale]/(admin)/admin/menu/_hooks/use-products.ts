import {
  mutationOptions,
  type QueryClient,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  hideDataOnAccessError,
  shouldRetry,
} from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { AdminProductsQuery } from "@/shared/_schemas/admin-products.schema";
import type { AdminProductDetails, ProductAction } from "@/shared/_types/admin-products.types";
import {
  fetchExtras,
  fetchProduct,
  fetchProducts,
  linkExtraToAll,
  runProductAction,
  saveDiscount,
  saveProduct,
} from "../_services/products-client.service";
import type { DiscountChange, ProductSave } from "../_types/products.types";
import { componentsKey } from "./use-combo-components";

// userId is in every key so two accounts on one browser never share data.
// hideDataOnAccessError needs them to start with "admin" and the userId
const listsKey = (userId: string) => ["admin", userId, "products", "list"] as const;

const isSameListExceptPage = (a: AdminProductsQuery, b: AdminProductsQuery) =>
  a.search === b.search &&
  a.type === b.type &&
  a.categoryId === b.categoryId &&
  a.availability === b.availability;

export const productsOptions = (userId: string, query: AdminProductsQuery) =>
  queryOptions({
    queryKey: [...listsKey(userId), query] as const,
    queryFn: userId
      ? (context) => hideDataOnAccessError(context, userId, fetchProducts(query, context.signal))
      : skipToken,
    // Keep the old page only while moving to another page of the same list.
    // This has to stay an inline function, or TanStack Query reuses the old result without asking again
    placeholderData: (previousData, previousQuery) => {
      if (!previousQuery) return undefined;
      const [, previousUserId, , , previous] = previousQuery.queryKey;
      return previousUserId === userId && isSameListExceptPage(previous, query) ? previousData : undefined;
    },
    retry: shouldRetry,
  });

export const productOptions = (userId: string, productId = "") =>
  queryOptions({
    queryKey: ["admin", userId, "products", "detail", productId] as const,
    queryFn:
      userId && productId
        ? (context) => hideDataOnAccessError(context, userId, fetchProduct(productId, context.signal))
        : skipToken,
    retry: shouldRetry,
    // A form is open on this data. Loading it again by itself would throw away what the admin typed,
    // and the server refuses an old copy anyway. Each visit loads it fresh
    staleTime: Infinity,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

// The add-ons a product can offer
export const extrasOptions = (userId: string) =>
  queryOptions({
    queryKey: ["admin", userId, "products", "extras"] as const,
    queryFn: userId ? (context) => hideDataOnAccessError(context, userId, fetchExtras(context.signal)) : skipToken,
    retry: shouldRetry,
  });

export const useExtras = (userId: string) => useQuery(extrasOptions(userId));

export const useProducts = (userId: string, query: AdminProductsQuery) =>
  useQuery(productsOptions(userId, query));

export const useProduct = (userId: string, productId?: string) =>
  useQuery(productOptions(userId, productId));

function changeOptions<T>(
  client: QueryClient,
  userId: string,
  change: (input: T) => ReturnType<typeof saveProduct>,
  opened?: AdminProductDetails,
) {
  return mutationOptions({
    mutationFn: change,
    // Fail right away without internet, instead of waiting and saving later by surprise
    networkMode: "always",
    onSuccess: (saved) => {
      if (opened) client.setQueryData(productOptions(userId, opened.id).queryKey, saved);
    },
    // After a failure too: the answer may be lost after the save, or a category was turned off
    onSettled: () => {
      void client.invalidateQueries({ queryKey: listsKey(userId) });
      void client.invalidateQueries({ queryKey: extrasOptions(userId).queryKey });
      void client.invalidateQueries({ queryKey: componentsKey(userId) });
      void client.invalidateQueries({ queryKey: ["admin", userId, "categories"] });
    },
  });
}

export const saveProductOptions = (client: QueryClient, userId: string, opened?: AdminProductDetails) =>
  changeOptions(client, userId, (save: ProductSave) => saveProduct(save, opened), opened);

export const productActionOptions = (client: QueryClient, userId: string, opened?: AdminProductDetails) =>
  changeOptions(
    client,
    userId,
    async (action: ProductAction) => {
      if (!opened) throw new Error("No product is open");
      return runProductAction(action, opened);
    },
    opened,
  );

export const discountOptions = (client: QueryClient, userId: string, opened?: AdminProductDetails) =>
  changeOptions(
    client,
    userId,
    async (change: DiscountChange) => {
      if (!opened) throw new Error("No product is open");
      return saveDiscount(change, opened);
    },
    opened,
  );

export const useSaveDiscount = (userId: string, opened?: AdminProductDetails) =>
  useMutation(discountOptions(useQueryClient(), userId, opened));

export const useSaveProduct = (userId: string, opened?: AdminProductDetails) =>
  useMutation(saveProductOptions(useQueryClient(), userId, opened));

export const useProductAction = (userId: string, opened?: AdminProductDetails) =>
  useMutation(productActionOptions(useQueryClient(), userId, opened));

export function useLinkExtraToAll(userId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ extraId, exceptId }: { extraId: string; exceptId?: string }) => linkExtraToAll(extraId, exceptId),
    networkMode: "always",
    onSettled: () => client.invalidateQueries({ queryKey: listsKey(userId) }),
  });
}
