import type { AdminProductsQuery } from "@/shared/_schemas/admin-products.schema";
import type {
  AdminProduct,
  AdminProductDetails,
  AdminProductResponse,
  AdminProductsResponse,
  LinkAllResponse,
  ProductAction,
  ProductExtrasResponse,
  ProductImageResponse,
} from "@/shared/_types/admin-products.types";
import type { DiscountChange, ProductProblemCode, ProductSave } from "../_types/products.types";
import { confirmPrices, getChanges } from "../_utils/products.utils";

// Runs in the browser. The server's part is src/shared/_services/admin-products.service.ts

export class ProductRequestError extends Error {
  constructor(
    status: number,
    // With a 409, or when the picture stopped the save
    public readonly code?: ProductProblemCode,
  ) {
    super("Request failed", { cause: status });
  }
}

async function getJson<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/products${path}`, options);
  if (!response.ok) {
    // The code picks a message, the server's own text stays out of the page.
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new ProductRequestError(response.status, body?.code);
  }
  return response.json();
}

const send = <T = AdminProductResponse>(path: string, method: "POST" | "PATCH", body: object) =>
  getJson<T>(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export function fetchProducts(query: AdminProductsQuery, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) params.set(name, String(value));
  }
  return getJson<AdminProductsResponse>(`?${params}`, { signal });
}

export const fetchProduct = (id: string, signal?: AbortSignal) =>
  getJson<AdminProductResponse>(`/${encodeURIComponent(id)}`, { signal });

export const fetchExtras = (signal?: AbortSignal) => getJson<ProductExtrasResponse>("/extras", { signal });

// Remembers where each picture went, so trying the save again doesn't upload it twice
const uploaded = new WeakMap<Blob, string>();

async function uploadPhoto(photo: Blob) {
  const saved = uploaded.get(photo);
  if (saved) return saved;
  try {
    const { data } = await getJson<ProductImageResponse>("/images", { method: "POST", body: photo });
    uploaded.set(photo, data.imageUrl);
    return data.imageUrl;
  } catch (error) {
    const status = error instanceof ProductRequestError ? Number(error.cause) : 0;
    if (status === 401 || status === 403) throw error;
    // The product wasn't sent yet, so the message has to be about the picture
    throw new ProductRequestError(status, status === 503 ? "IMAGE_UPLOADS_OFF" : "IMAGE_FAILED");
  }
}

// One request per click, so everything is saved or nothing. Only publishing confirms prices,
// and a published product does it for the ones that changed
export async function saveProduct({ data, photo, isPublishing, comboTotal }: ProductSave, opened?: AdminProductDetails) {
  const imageUrl = photo ? await uploadPhoto(photo) : data.imageUrl;
  const product = confirmPrices({ ...data, imageUrl }, opened, isPublishing);
  // The server compares it with the prices it has now
  const total = product.kind === "COMBO" && comboTotal !== undefined ? { comboTotal } : {};
  if (!opened) return send(isPublishing ? "/publish" : "", "POST", { ...product, ...total });

  const path = `/${encodeURIComponent(opened.id)}`;
  const edited = getChanges(product, opened);
  // A new name has nothing to do with the prices of the items
  const isPricing = isPublishing || "comboItems" in edited || "basePrice" in edited;
  const changes = { ...edited, ...(isPricing && total) };
  // With this date the server can tell if someone else changed it since then
  const { updatedAt } = opened;
  const isConfirming = product.confirmedPrice || product.variants.some(({ confirmedPrice }) => confirmedPrice);
  if (isPublishing || isConfirming) return send(`${path}/publish`, "POST", { updatedAt, product: changes });
  return send(path, "PATCH", { ...changes, updatedAt });
}

export const saveDiscount = (change: DiscountChange, { id, updatedAt }: AdminProduct) =>
  send(`/${encodeURIComponent(id)}`, "PATCH", { ...change, updatedAt });

const comboDecisions: Partial<Record<ProductAction, string>> = { reactivate: "REACTIVATE", "keep-off": "KEEP_OFF" };

export function runProductAction(action: ProductAction, { id, updatedAt, comboEvent }: AdminProductDetails) {
  const path = `/${encodeURIComponent(id)}`;
  const decision = comboDecisions[action];
  // About the last thing the admin saw happen to the combo, not about the form's copy
  if (decision) return send(`${path}/combo-stop`, "POST", { eventId: comboEvent?.id, decision });
  return send(`${path}/${action}`, "POST", { updatedAt });
}

export const linkExtraToAll = (extraId: string, exceptId?: string) =>
  send<LinkAllResponse>(`/${encodeURIComponent(extraId)}/link-all`, "POST", { exceptId });
