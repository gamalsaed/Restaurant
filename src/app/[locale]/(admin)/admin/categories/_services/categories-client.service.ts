import type { CategoriesOrder, CategoryData } from "@/shared/_schemas/admin-categories.schema";
import type {
  AdminCategoriesResponse,
  AdminCategory,
  AdminCategoryResponse,
} from "@/shared/_types/admin-categories.types";

// Runs in the browser. The server's part is src/shared/_services/admin-categories.service.ts

async function getJson<T>(options: RequestInit, rest = ""): Promise<T> {
  const response = await fetch(`/api/admin/categories${rest}`, options);
  // The status is enough to pick a message, the server's own text stays out of the page
  if (!response.ok) throw new Error("Request failed", { cause: response.status });
  return response.json();
}

export const fetchCategories = (signal?: AbortSignal) =>
  getJson<AdminCategoriesResponse>({ signal });

export const reorderCategories = (order: CategoriesOrder) =>
  getJson<AdminCategoriesResponse>({
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(order),
  });

// Only the switch, and the date of the copy the admin decided on
export const saveCategoryStatus = ({ id, updatedAt }: AdminCategory, isActive: boolean) =>
  getJson<AdminCategoryResponse>(
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive, updatedAt }),
    },
    `/${encodeURIComponent(id)}/status`,
  );

// Adds a new category, or changes the one that was opened
export function saveCategory(data: CategoryData, opened?: AdminCategory) {
  return getJson<AdminCategoryResponse>(
    {
      method: opened ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      // With this date the server can tell if someone else changed it since then
      body: JSON.stringify(opened ? { ...data, updatedAt: opened.updatedAt } : data),
    },
    opened && `?id=${encodeURIComponent(opened.id)}`,
  );
}
