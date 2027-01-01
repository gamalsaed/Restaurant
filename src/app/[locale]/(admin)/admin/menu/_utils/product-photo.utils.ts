import { maxImageBytes, photoSize } from "@/shared/_utils/product-image.utils";

// Draws the picture again before the upload, at the size the server keeps. Phone photos get much smaller,
// and hidden details like where it was taken are left behind. Throws when the file isn't a picture
export async function preparePhoto(file: Blob, size = photoSize): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size.width / bitmap.width, size.height / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (context) context.imageSmoothingQuality = "high";
  context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // PNG stays PNG, it can have a clear background.
  // High quality, because the server compresses it once more
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!photo || photo.size > maxImageBytes) throw new Error("The picture can't be used");
  return photo;
}
