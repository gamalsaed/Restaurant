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

export type AdminCategoriesResponse = {
  success: true;
  data: AdminCategory[];
};

export type AdminCategoryResponse = {
  success: true;
  data: AdminCategory;
};
