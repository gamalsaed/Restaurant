import type { AdminProductsQuery, ProductData } from "@/shared/_schemas/admin-products.schema";
import type {
  AdminProduct,
  AdminProductResponse,
  AdminProductsResponse,
  ProductAction,
  ProductConflictCode,
} from "@/shared/_types/admin-products.types";

// Runs in the browser. The server's part is src/shared/_services/admin-products.service.ts

export class ProductRequestError extends Error {
  constructor(
    status: number,
    // Only with a 409
    public readonly code?: ProductConflictCode,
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

const send = (path: string, method: "POST" | "PATCH", body: object) =>
  getJson<AdminProductResponse>(path, {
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

// Adds a new product, or changes the one that was opened
export function saveProduct({ imageUrl, basePrice, ...data }: ProductData, opened?: AdminProduct) {
  if (!opened) return send("", "POST", { ...data, imageUrl, basePrice });

  return send(`/${encodeURIComponent(opened.id)}`, "PATCH", {
    ...data,
    // An old picture or price may break today's rules, so they're only sent when they changed
    ...(imageUrl !== opened.imageUrl && { imageUrl }),
    ...(basePrice !== opened.basePrice && { basePrice }),
    // With this date the server can tell if someone else changed it since then
    updatedAt: opened.updatedAt,
  });
}

export const runProductAction = (action: ProductAction, { id, updatedAt }: AdminProduct) =>
  send(`/${encodeURIComponent(id)}/${action}`, "POST", { updatedAt });
