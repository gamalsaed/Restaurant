import { UtensilsCrossed } from "lucide-react";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "cn";
import type { ProductPhotoProps } from "@/app/[locale]/(customer)/products/_types/product.types";

export function ProductPhoto({
  product,
  category,
  imageUrl,
  optionLabel,
  isOverlay,
}: ProductPhotoProps) {
  const isEnglish = useLocale() === "en";
  const [brokenUrl, setBrokenUrl] = useState<string>();

  const name = (isEnglish && product.nameEn) || product.nameAr;
  // The design shows the name in the other language under the title
  const otherName = isEnglish ? product.nameAr : product.nameEn;
  const categoryName =
    category && ((isEnglish && category.nameEn) || category.nameAr);

  return (
    <Card className="gap-0 overflow-hidden p-0 md:rtl:order-last">
      <div
        className={cn(
          "relative",
          isOverlay ? "h-44 sm:h-56 md:h-80 lg:h-107.5" : "h-56 md:h-80 xl:h-110",
        )}
      >
        {imageUrl && imageUrl !== brokenUrl ? (
          <Image
            src={imageUrl}
            alt={optionLabel ? `${name} - ${optionLabel}` : name}
            fill
            preload={!isOverlay}
            sizes={`${isOverlay ? "(min-width: 1024px) 404px, " : ""}(min-width: 768px) 43vw, 100vw`}
            className="object-cover"
            onError={() => setBrokenUrl(imageUrl)}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
            <UtensilsCrossed aria-hidden="true" className="size-10" />
          </div>
        )}
      </div>

      {/* On mobile the name is right below, so only the chosen option shows here */}
      <div
        className={cn(
          "px-4 py-2.5 text-[13px] leading-5 text-muted-foreground md:p-5",
          (isOverlay || !optionLabel) && "max-md:hidden",
        )}
      >
        <p className="text-[22px] leading-8 font-bold text-foreground max-md:hidden">
          {name}
        </p>
        {otherName && (
          <p lang={isEnglish ? "ar" : "en"} className="mt-1 max-md:hidden">
            {otherName}
          </p>
        )}
        <p className="md:mt-1">
          <span className="max-md:hidden">
            {categoryName}
            {categoryName && optionLabel && " / "}
          </span>
          {optionLabel}
        </p>
      </div>
    </Card>
  );
}
