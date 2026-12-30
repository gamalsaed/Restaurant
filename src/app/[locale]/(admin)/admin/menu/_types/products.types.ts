import type { AdminProductsQuery, ProductData } from "@/shared/_schemas/admin-products.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import type { AdminProduct, ProductAction } from "@/shared/_types/admin-products.types";
import type { DataTablePageInfo } from "@/shared/_types/data-table.types";

export type ProductsManagementProps = {
  // From the session the server checked. Nothing loads without it
  userId: string;
  currency: string;
};

export type ProductsFiltersProps = {
  filters: AdminProductsQuery;
  searchInput: string;
  setSearchInput: (value: string) => void;
  // undefined means all of them
  setCategoryId: (id: string | undefined) => void;
  setAvailability: (availability: AdminProductsQuery["availability"]) => void;
  hasActiveFilters: boolean;
  clearFilters: () => void;
  categories: AdminCategory[] | undefined;
  currency: string;
};

export type ProductsTableProps = {
  products: AdminProduct[] | undefined;
  pagination: DataTablePageInfo | undefined;
  onPageChange: (page: number) => void;
  hasActiveFilters: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
  // Carries the list's filters, so "back" opens the same list. Keep it the same function between renders
  getHref: (productId: string) => string;
  currency: string;
};

export type ProductEditorProps = ProductsManagementProps & {
  // Without it, saving adds a new product
  productId?: string;
};

export type ProductFormProps = {
  // The saved values to start with. The form is empty without it
  product?: AdminProduct;
  userId: string;
  currency: string;
  onSave: (data: ProductData) => void;
  isSaving: boolean;
  onAction: (action: ProductAction) => void;
  // The one that is running now
  action?: ProductAction;
  error: Error | null;
  // Throws away what was typed and shows what is saved now
  onReload: () => void;
  isReloading: boolean;
};

export type ProductActionsProps = Pick<ProductFormProps, "currency" | "isSaving" | "onAction" | "action"> & {
  product: AdminProduct;
  // Something typed isn't saved yet
  isDirty: boolean;
};

export type ProductImageProps = {
  // What is typed in the form, so it may be wrong
  url: string | null;
};

export type SavedProductProps = {
  product: AdminProduct;
};
