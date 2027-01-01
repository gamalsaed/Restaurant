import { ImageUp, Trash2 } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { getImageStorageUrl, isProductImage } from "@/shared/_utils/product-image.utils";
import { usePhotoUrl } from "../_hooks/use-photo-url";
import type { ProductImageProps } from "../_types/products.types";
import { preparePhoto } from "../_utils/product-photo.utils";

// Shows the picture before it's saved, and takes one from the device.
// Nothing is uploaded until the admin saves
export function ProductImage({ url, photo, size, offHint, onPhotoChange, onRemove }: ProductImageProps) {
  const t = useTranslations("Admin.Products.Image");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const photoUrl = usePhotoUrl(photo);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const [isBadFile, setIsBadFile] = useState(false);
  const canUpload = !!getImageStorageUrl();

  // A half typed or outside address is never requested
  const typed = url?.trim() || undefined;
  const src = photo ? photoUrl : typed && isProductImage(typed) ? typed : undefined;
  const isBroken = src === brokenUrl;

  async function choosePhoto(file?: File) {
    if (!file) return;
    const prepared = await preparePhoto(file, size).catch(() => undefined);
    setIsBadFile(!prepared);
    if (prepared) onPhotoChange(prepared);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex aspect-3/2 items-center justify-center overflow-hidden rounded-lg border bg-background p-3 text-center text-[0.8125rem] text-muted-foreground">
        {src && !isBroken ? (
          <Image
            // Another picture starts again
            key={src}
            src={src}
            alt={t("preview")}
            fill
            unoptimized
            className="object-cover"
            onError={() => setBrokenUrl(src)}
          />
        ) : (
          <p role="status">{t(src ? "broken" : "empty")}</p>
        )}
      </div>

      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={({ target }) => {
          void choosePhoto(target.files?.[0]);
          // So the same file can be chosen again
          target.value = "";
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={!canUpload}
          aria-describedby={`${id}-hint`}
          onClick={() => input.current?.click()}
        >
          <ImageUp aria-hidden="true" />
          {t(src ? "replace" : "upload")}
        </Button>
        {(photo || typed) && (
          <Button type="button" variant="outline" onClick={() => (photo ? onPhotoChange(undefined) : onRemove())}>
            <Trash2 aria-hidden="true" />
            {t("remove")}
          </Button>
        )}
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {photo ? t("waiting") : canUpload ? t("uploadHint") : (offHint ?? t("uploadOff"))}
      </p>
      {isBadFile && (
        <p role="alert" className="text-xs font-bold text-destructive">
          {t("badFile")}
        </p>
      )}
    </div>
  );
}
