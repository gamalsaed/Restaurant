"use client";

import { UtensilsCrossed } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { HomeImageProps } from "@/shared/_types/home-content.types";

export function HomeImage({ image, fallback, sizes, preload }: HomeImageProps) {
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const shown = image && image.url !== brokenUrl ? image : fallback;

  if (!shown) {
    return (
      <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
        <UtensilsCrossed aria-hidden="true" className="size-8" />
      </div>
    );
  }
  return (
    <Image
      key={shown.url}
      src={shown.url}
      alt={shown.alt}
      fill
      preload={preload}
      sizes={sizes}
      className="object-cover"
      // Nothing is left to try after the fallback
      onError={shown === image ? () => setBrokenUrl(shown.url) : undefined}
    />
  );
}
