import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buildProductSchema } from "@/shared/_schemas/admin-products.schema";
import type { ProductImageProps } from "../_types/products.types";

const { imageUrl: imageSchema } = buildProductSchema().shape;

// Shows the picture of the path in the form, before it's saved
export function ProductImage({ url }: ProductImageProps) {
  const t = useTranslations("Admin.Products.Form");
  const [brokenUrl, setBrokenUrl] = useState<string>();
  // A half typed or outside address is never requested
  const src = imageSchema.safeParse(url).data;
  const isBroken = src === brokenUrl;

  return (
    <div className="relative flex aspect-3/2 items-center justify-center overflow-hidden rounded-lg border bg-background p-3 text-center text-[0.8125rem] text-muted-foreground">
      {src && !isBroken ? (
        <Image
          // Another path starts again
          key={src}
          src={src}
          alt={t("imagePreview")}
          fill
          unoptimized
          className="object-cover"
          onError={() => setBrokenUrl(src)}
        />
      ) : (
        <p role="status">{t(src ? "imageBroken" : "imageEmpty")}</p>
      )}
    </div>
  );
}
