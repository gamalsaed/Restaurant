"use client";

import { Clock, Plus, UtensilsCrossed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useContext, useState } from "react";
import type { ProductCardProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { checkDiscount, openProduct } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { DiscountContext } from "./discount-provider";
import { ProductPrice } from "./product-price";

export function ProductCard(props: ProductCardProps) {
    const product = checkDiscount(props.product, useContext(DiscountContext));
    const t = useTranslations("ProductCard");
    const isEnglish = useLocale() === "en";
    const [brokenUrl, setBrokenUrl] = useState<string>();

    // English text is optional in the database, so fall back to Arabic
    const name = (isEnglish && product.nameEn) || product.nameAr;
    const description = (isEnglish && product.descriptionEn) || product.descriptionAr;

    return (
        <Card className="relative h-full gap-0 py-0 transition-colors hover:border-primary motion-reduce:transition-none">
            <div className="relative aspect-3/2 overflow-hidden">
                {product.imageUrl && product.imageUrl !== brokenUrl ? (
                    <Image
                        src={product.imageUrl}
                        alt=""
                        fill
                        sizes="(min-width: 768px) 33vw, 50vw"
                        className="object-cover transition-transform duration-300 motion-safe:group-hover/card:scale-105 motion-reduce:transition-none"
                        onError={() => setBrokenUrl(product.imageUrl ?? undefined)}
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                        <UtensilsCrossed aria-hidden="true" className="size-8" />
                    </div>
                )}
                {product.discountPercent !== null && (
                    <Badge className="absolute start-2.5 top-2.5 bg-sun text-foreground">
                        {t("discount", { percent: product.discountPercent })}
                    </Badge>
                )}
                {product.upcomingDiscountPercent !== null && (
                    <Badge className="absolute start-2.5 top-2.5 bg-warning">
                        <Clock aria-hidden="true" />
                        {t("upcoming", { percent: product.upcomingDiscountPercent })}
                    </Badge>
                )}
            </div>

            <div className="flex flex-1 flex-col gap-1 p-3 md:p-4">
                <h3 className="text-base leading-6 font-black wrap-anywhere md:text-xl md:leading-8">{name}</h3>
                <p className="line-clamp-2 text-xs leading-4.5 text-muted-foreground md:text-[13px] md:leading-5">
                    {description}
                </p>

                {/* mt-auto lines the buttons up when descriptions differ in length */}
                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 self-center text-[13px] leading-5 font-extrabold text-primary md:text-base md:leading-6">
                        <ProductPrice product={product} />
                    </div>

                    <Link
                        href={`/products/${product.slug}`}
                        // Still a real link, so a new tab gets the full page
                        onNavigate={(event) => {
                            event.preventDefault();
                            openProduct(product.slug);
                        }}
                        aria-label={t("customizeProduct", { name })}
                        // after covers the whole card, so a press anywhere on it opens the product
                        className={cn(
                            buttonVariants({ size: "icon" }),
                            "rounded-full after:absolute after:inset-0",
                        )}
                    >
                        <Plus aria-hidden="true" className="size-5.5" />
                    </Link>
                </div>
            </div>
        </Card>
    );
}
