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
import type { CategoryData } from "@/shared/_schemas/admin-categories.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import { fetchCategories, reorderCategories, saveCategory } from "../_services/categories-client.service";

export const categoriesOptions = (userId: string) =>
  queryOptions({
    // userId is in the key so two accounts on one browser never share data.
    // hideDataOnAccessError needs it to start with "admin" and the userId
    queryKey: ["admin", userId, "categories"],
    queryFn: userId
      ? (context) => hideDataOnAccessError(context, userId, fetchCategories(context.signal))
      : skipToken,
    retry: shouldRetry,
  });

export function useCategories(userId: string) {
  return useQuery(categoriesOptions(userId));
}

export const saveCategoryOptions = (client: QueryClient, opened?: AdminCategory) =>
  mutationOptions({
    mutationFn: (data: CategoryData) => saveCategory(data, opened),
    // Fail right away without internet, instead of waiting and saving later by surprise
    networkMode: "always",
    // After a failure too: the answer may be lost after the save, or the admin lost access
    onSettled: () => {
      void client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[2] === "categories" });
    },
  });

export function useSaveCategory(opened?: AdminCategory) {
  return useMutation(saveCategoryOptions(useQueryClient(), opened));
}

// The same numbers the server gives them
const applyOrder = (categories: AdminCategory[], ids: string[]) =>
  ids.flatMap((id, index) => {
    const category = categories.find((category) => category.id === id);
    return category ? [{ ...category, displayOrder: index + 1 }] : [];
  });

export const reorderCategoriesOptions = (client: QueryClient, userId: string) => {
  const { queryKey } = categoriesOptions(userId);
  const mutationKey = ["reorder-categories"];

  return mutationOptions({
    mutationKey,
    mutationFn: reorderCategories,
    networkMode: "always",
    // One after the other, so the last move is the one that stays
    scope: { id: "reorder-categories" },
    onMutate: (ids) => {
      // Show the new order right away. A list that is still loading would bring the old one back
      void client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, (old) => old && { ...old, data: applyOrder(old.data, ids) });
    },
    onSettled: () => {
      // Another move is waiting, so the server doesn't have the final order yet
      if (client.isMutating({ mutationKey }) === 1) void client.invalidateQueries({ queryKey });
    },
  });
};

export function useReorderCategories(userId: string) {
  return useMutation(reorderCategoriesOptions(useQueryClient(), userId));
}
