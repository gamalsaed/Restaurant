import type { ProductImageResponse } from "@/shared/_types/admin-products.types";
import type { AdminHomeResponse, HomeContent, HomeImage } from "@/shared/_types/home-content.types";
import type { HomePhotos, HomeSave } from "../_types/home-form.types";

// Runs in the browser. The server's part is src/shared/_services/admin-home.service.ts

export class HomeRequestError extends Error {
  constructor(
    status: number,
    // With a 409, or when a picture stopped the save
    public readonly code?: "HOME_CHANGED" | "IMAGE_UPLOADS_OFF" | "IMAGE_FAILED",
  ) {
    super("Request failed", { cause: status });
  }
}

async function getJson<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/home${path}`, options);
  if (!response.ok) {
    // A proxy can answer with a page instead of JSON
    const body = await response.json().catch(() => null);
    throw new HomeRequestError(response.status, body?.code);
  }
  return response.json();
}

export const fetchHome = (signal?: AbortSignal) => getJson<AdminHomeResponse>("", { signal });

// Remembers where each picture went, so trying the save again doesn't upload it twice
const uploaded = new WeakMap<Blob, string>();

async function uploadPhoto(photo: Blob) {
  if (uploaded.has(photo)) return;
  try {
    const { data } = await getJson<ProductImageResponse>("/images", { method: "POST", body: photo });
    uploaded.set(photo, data.imageUrl);
  } catch (error) {
    const status = error instanceof HomeRequestError ? Number(error.cause) : 0;
    if (status === 401 || status === 403) throw error;
    // The page wasn't sent yet, so the message has to be about the picture
    throw new HomeRequestError(status, status === 503 ? "IMAGE_UPLOADS_OFF" : "IMAGE_FAILED");
  }
}

// The page with its new pictures. One that isn't uploaded yet gets an address that only passes the checks
export function withPhotos(content: HomeContent, photos: HomePhotos): HomeContent {
  const replace = <T extends HomeImage | null>(image: T, photo?: Blob) =>
    image && photo ? { ...image, url: uploaded.get(photo) ?? "/images/waiting.webp" } : image;
  return {
    ...content,
    hero: content.hero && { ...content.hero, image: replace(content.hero.image, photos.hero) },
    banners: content.banners.map((banner) => ({ ...banner, image: replace(banner.image, photos[banner.id]) })),
  };
}

export async function saveHome({ content, photos, version }: HomeSave) {
  for (const photo of Object.values(photos)) await uploadPhoto(photo);
  return getJson<AdminHomeResponse>("", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: withPhotos(content, photos), expected: { version } }),
  });
}
