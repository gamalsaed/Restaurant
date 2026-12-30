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
        <Card className="h-full gap-0 py-0">
            <div className="relative h-29.5 md:h-41.5">
                {product.imageUrl && product.imageUrl !== brokenUrl ? (
                    <Image
                        src={product.imageUrl}
                        alt=""
                        fill
                        sizes="(min-width: 768px) 33vw, 50vw"
                        className="object-cover"
                        onError={() => setBrokenUrl(product.imageUrl ?? undefined)}
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                        <UtensilsCrossed aria-hidden="true" className="size-8" />
                    </div>
                )}
                {product.discountPercent !== null && (
                    <Badge className="absolute start-2.5 top-2.5">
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

            <div className="flex flex-1 flex-col gap-1.5 p-2.5 md:p-3.5">
                <h3 className="text-base leading-5.75 font-bold md:text-xl md:leading-7.25">{name}</h3>
                <p className="text-xs leading-4 text-muted-foreground md:text-[13px] md:leading-4.75">
                    {description}
                </p>

                {/* mt-auto lines the buttons up when descriptions differ in length */}
                <div className="mt-auto flex flex-wrap items-center gap-1.5 text-xs leading-4 font-bold text-secondary-foreground md:min-h-6.25 md:text-[13px]">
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
                    className={cn(buttonVariants({ variant: "outline" }), "w-full min-w-0")}
                >
                    <span className="md:hidden">{t("customizeShort")}</span>
                    <span className="max-md:hidden">{t("customize")}</span>
                    <Plus aria-hidden="true" className="size-4.5" />
                </Link>
            </div>
        </Card>
    );
}
