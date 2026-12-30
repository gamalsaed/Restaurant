// Types only, so client components can import this file

export type AdminCategory = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  displayOrder: number;
  isActive: boolean;
  // ISO date in UTC
  updatedAt: string;
};

// Sent with a 409. The first is for an edit, the second for a new order
export type CategoryConflictCode = "CATEGORY_CHANGED" | "CATEGORY_ORDER_CHANGED";

export type AdminCategoriesResponse = {
  success: true;
  data: AdminCategory[];
};

export type AdminCategoryResponse = {
  success: true;
  data: AdminCategory;
};
