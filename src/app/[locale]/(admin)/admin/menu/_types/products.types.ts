import type { ReactElement } from "react";
import type { Control } from "react-hook-form";
import type { AdminProductsQuery, ProductData, ProductInput } from "@/shared/_schemas/admin-products.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import type {
  AdminProduct,
  AdminProductDetails,
  ProductAction,
  ProductConflictCode,
} from "@/shared/_types/admin-products.types";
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

export type ProductProblemCode = ProductConflictCode | "IMAGE_FAILED" | "IMAGE_UPLOADS_OFF";

// One click on a save button
export type ProductSave = {
  data: ProductData;
  // A picture from the admin's device, uploaded with the save. It wins over the typed address
  photo?: Blob;
  isPublishing: boolean;
};

// Something the publish button waits for. The index is the place of a choice
export type RequiredField = {
  field: Exclude<keyof ProductInput, "kind" | "isAvailable" | "isFeatured"> | "choice" | "choiceName" | "choicePrice";
  index?: number;
};

export type ProductFormProps = {
  // The saved values to start with. The form is empty without it
  product?: AdminProductDetails;
  userId: string;
  currency: string;
  // Where cancel goes, with the list's filters
  listHref: string;
  onSave: (save: ProductSave) => void;
  // The button that is running now
  saving?: "save" | "publish";
  onAction: (action: ProductAction) => void;
  // The one that is running now
  action?: ProductAction;
  error: Error | null;
  // Throws away what was typed and shows what is saved now
  onReload: () => void;
  isReloading: boolean;
};

export type ProductOptionsProps = {
  control: Control<ProductInput, unknown, ProductData>;
  product?: AdminProductDetails;
  currency: string;
};

export type ProductExtrasProps = {
  // In the order the customer sees them
  value: string[];
  onChange: (ids: string[]) => void;
  product?: AdminProductDetails;
  userId: string;
  currency: string;
};

export type ExtrasOrderProps = {
  items: { id: string; name: string }[];
  onChange: (ids: string[]) => void;
};

export type ExtraDialogProps = {
  // The add-on to change. Without one, saving adds a new one
  extraId?: string;
  // Any other add-on, to suggest its category for the new one
  exampleId?: string;
  // The product whose form is open, if it's saved already
  productId?: string;
  userId: string;
  currency: string;
  // The open product should offer it too
  onPick: (id: string) => void;
  onClose: () => void;
};

export type ExtraFormProps = Pick<ExtraDialogProps, "userId" | "currency"> & {
  extra?: AdminProductDetails;
  categoryId?: string;
  // toAll: offer it with every product
  onSave: (data: ProductData, options: { isChanged: boolean; toAll: boolean }) => void;
  isSaving: boolean;
  error: Error | null;
  onReload: () => void;
};

export type ProductSaveProps = Pick<
  ProductFormProps,
  "product" | "currency" | "listHref" | "saving" | "error" | "onReload" | "isReloading"
> & {
  control: Control<ProductInput, unknown, ProductData>;
  // Reads what is typed now, by the form's own rules
  validate: (values: ProductInput) => { data?: ProductData; invalid: PropertyKey[][] };
  hasPhoto: boolean;
  isCategoryActive: (id: string) => boolean;
  isBusy: boolean;
  onSave: (isPublishing: boolean) => void;
};

export type ProductActionsProps = Pick<ProductFormProps, "currency" | "onAction" | "action"> & {
  product: AdminProduct;
  isSaving: boolean;
  // Something typed isn't saved yet
  isDirty: boolean;
};

export type ProductImageProps = {
  // What is typed in the form, so it may be wrong
  url: string | null;
  photo?: Blob;
  onPhotoChange: (photo?: Blob) => void;
  // Clears the typed address
  onRemove: () => void;
};

export type ConfirmDialogProps = {
  title: string;
  text: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  // Opens it with a button, or from outside with onClose
  trigger?: ReactElement;
  isOpen?: boolean;
  onClose?: () => void;
};

export type SavedProductProps = {
  product: AdminProduct;
  listHref: string;
  productHref: string;
};
