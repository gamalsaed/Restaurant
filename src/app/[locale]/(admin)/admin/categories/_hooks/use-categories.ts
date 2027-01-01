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
import type { CategoriesOrder, CategoryData } from "@/shared/_schemas/admin-categories.schema";
import type { AdminCategoriesResponse, AdminCategory } from "@/shared/_types/admin-categories.types";
import {
  fetchCategories,
  reorderCategories,
  saveCategory,
  saveCategoryStatus,
} from "../_services/categories-client.service";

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

// Turns the opened category on or off
export const categoryStatusOptions = (client: QueryClient, userId: string) =>
  mutationOptions({
    mutationFn: (opened: AdminCategory) => saveCategoryStatus(opened, !opened.isActive),
    networkMode: "always",
    // The row has the new state and date at once, not only when the list is back
    onSuccess: ({ data: saved }) => {
      client.setQueryData(
        categoriesOptions(userId).queryKey,
        (old) =>
          old && {
            ...old,
            data: old.data.map((category) =>
              category.id === saved.id ? { ...saved, displayOrder: category.displayOrder } : category,
            ),
          },
      );
    },
    // The menu's lists and pickers show it too. Not the product that is open, a form can be on it
    onSettled: () => {
      void client.invalidateQueries({
        predicate: ({ queryKey: [, owner, name, part] }) =>
          owner === userId && (name === "categories" || (name === "products" && part !== "detail")),
      });
    },
  });

export function useCategoryStatus(userId: string) {
  return useMutation(categoryStatusOptions(useQueryClient(), userId));
}

// The same numbers the server gives them
const applyOrder = (categories: AdminCategory[], ids: string[]) =>
  ids.flatMap((id, index) => {
    const category = categories.find((category) => category.id === id);
    return category ? [{ ...category, displayOrder: index + 1 }] : [];
  });

// The last list that came from the server, not the one a move shows before it's saved
type MoveContext = { server: { list: AdminCategoriesResponse | undefined } };

export const reorderCategoriesOptions = (client: QueryClient, userId: string) => {
  const { queryKey } = categoriesOptions(userId);
  const mutationKey = ["reorder-categories"];

  return mutationOptions({
    mutationKey,
    mutationFn: reorderCategories,
    networkMode: "always",
    // One after the other, so the last move is the one that stays
    scope: { id: "reorder-categories" },
    onMutate: ({ ids }: CategoriesOrder): MoveContext => {
      // Moves that wait for each other share one, because the later ones start from an order that isn't saved yet
      const waiting = client.getMutationCache().findAll({ mutationKey, status: "pending" });
      const server = waiting.map(({ state }) => (state.context as MoveContext | undefined)?.server).find(Boolean);
      const context = { server: server ?? { list: client.getQueryData(queryKey) } };

      // Show the new order right away. A list that is still loading would bring the old one back
      void client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, (old) => old && { ...old, data: applyOrder(old.data, ids) });
      return context;
    },
    onSuccess: (saved, _order, { server }) => {
      server.list = saved;
    },
    onSettled: (_saved, _error, _order, context) => {
      // Another move is waiting. If this one failed the server refuses that one too, its expectedIds were never saved
      if (client.isMutating({ mutationKey }) !== 1) return;
      // Back to what the server has, even if asking for the list again fails
      if (context) client.setQueryData(queryKey, context.server.list);
      void client.invalidateQueries({ queryKey });
    },
  });
};

export function useReorderCategories(userId: string) {
  return useMutation(reorderCategoriesOptions(useQueryClient(), userId));
}
