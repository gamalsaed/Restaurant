import "server-only";

import sharp from "sharp";
import { getImageStorageUrl, imageBucket, maxImageBytes, maxImageSide, photoSize } from "../_utils/product-image.utils";

// Most photos stop at the first step. One with a lot of detail goes on until it's small enough,
// and the last step is kept whatever its size, because food has to keep looking good
const goodSize = 300 * 1024;
const steps = [
  { scale: 1, quality: 80 },
  { scale: 1, quality: 72 },
  { scale: 1, quality: 65 },
  { scale: 5 / 6, quality: 65 },
];

// The key can do anything in the project, so it stays on the server
const getStorageKey = () => process.env.SUPABASE_SECRET_KEY;

export const isImageStorageReady = () => Boolean(getImageStorageUrl() && getStorageKey());

// Opens the whole picture and writes a small WebP from its pixels, so a broken file never gets stored,
// and neither does anything hidden in it, like where the photo was taken.
// https://sharp.pixelplumbing.com/api-constructor and https://sharp.pixelplumbing.com/api-output
export async function convertProductImage(file: Uint8Array, size = photoSize) {
  try {
    // Reads only the size, so a huge picture is refused before it's opened
    const { width, height } = await sharp(file, { limitInputPixels: false }).metadata();
    if (Math.max(width, height) > maxImageSide) return "too-big";

    const picture = sharp(file, { failOn: "warning", limitInputPixels: maxImageSide ** 2, autoOrient: true });
    let photo = new Uint8Array();
    for (const { scale, quality } of steps) {
      const width = Math.round(size.width * scale);
      const height = Math.round(size.height * scale);
      photo = new Uint8Array(
        await picture.clone().resize({ width, height, fit: "inside", withoutEnlargement: true }).webp({ quality }).toBuffer(),
      );
      if (photo.length <= goodSize) break;
    }
    return photo.length > maxImageBytes ? "too-big" : photo;
  } catch {
    return "broken";
  }
}

// Takes a photo from convertProductImage and returns its public address. Check requireAdmin before calling it.
// https://supabase.com/docs/guides/storage/uploads/standard-uploads
export async function uploadProductImage(photo: Uint8Array<ArrayBuffer>, folder = "products") {
  const publicUrl = getImageStorageUrl();
  const key = getStorageKey();
  if (!publicUrl || !key) throw new Error("Image storage is not set up");

  // A new name every time, so an upload never replaces a picture that is used somewhere
  const name = `${folder}/${crypto.randomUUID()}.webp`;
  const response = await fetch(`${new URL(publicUrl).origin}/storage/v1/object/${imageBucket}/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "image/webp" },
    body: photo,
    // The key must not follow a redirect to another place
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  // Its answer can have private details, the status is enough for the log
  if (!response.ok) throw new Error(`Image storage answered ${response.status}`);
  return `${publicUrl}${name}`;
}
