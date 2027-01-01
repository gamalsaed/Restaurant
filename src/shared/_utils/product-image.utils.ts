// Where product pictures can come from. The form, the API, the customer menu and next.config.ts all follow this

export const imageBucket = "images";

const extension = String.raw`\.(?:jpe?g|png|webp|avif|gif)$`;

// A picture inside this site, like /images/products/burger.jpg
const localImage = new RegExp(String.raw`^\/(?!\/)[^\s\\?#%\p{Cc}]+${extension}`, "iu");
const storedImage = new RegExp(String.raw`^[\w./-]+${extension}`, "i");

// Undefined until the storage is set up. Only https, so a wrong setting can't open anything else
export function getImageStorageUrl(projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  if (!projectUrl || !URL.canParse(projectUrl)) return undefined;
  const { protocol, origin } = new URL(projectUrl);
  return protocol === "https:" ? `${origin}/storage/v1/object/public/${imageBucket}/` : undefined;
}

export function isProductImage(value: string) {
  if (value.split("/").includes("..")) return false;
  const storage = getImageStorageUrl();
  // Compared as text: no login, port, query or other spelling of the address fits
  if (storage && value.startsWith(storage)) return storedImage.test(value.slice(storage.length));
  return localImage.test(value);
}

export const maxImageBytes = 4 * 1024 * 1024;
// In pixels. A tiny file can open into a huge picture
export const maxImageSide = 4000;
// The most a stored photo needs. The browser shrinks to this too, so the upload is small
export const photoSize = { width: 1200, height: 1600 };
// The home page shows its pictures across the screen
export const homePhotoSize = { width: 1920, height: 1920 };

// JPEG, then PNG
const signatures = [
  [0xff, 0xd8, 0xff],
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
];

// A quick first look at the file itself. Its name and the type the browser sends can say anything.
// It doesn't prove the picture opens, cleanProductImage does that
export const looksLikeImage = (file: Uint8Array) =>
  signatures.some((bytes) => bytes.every((byte, index) => file[index] === byte));
