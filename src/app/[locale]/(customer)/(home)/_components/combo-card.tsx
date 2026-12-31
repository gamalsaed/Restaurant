"use client";

import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useContext } from "react";
import { DiscountContext } from "@/app/[locale]/(customer)/_components/discount-provider";
import { ProductPrice } from "@/app/[locale]/(customer)/_components/product-price";
import type { ProductCardProps } from "@/app/[locale]/(customer)/products/_types/product.types";
import { checkDiscount, openProduct } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import { ComboContents } from "@/app/[locale]/(customer)/products/_components/combo-contents";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";

export function ComboCard(props: ProductCardProps) {
    const product = checkDiscount(props.product, useContext(DiscountContext));
    const t = useTranslations("HomePage.combos");
    const isEnglish = useLocale() === "en";

    return (
        <Card className="grid h-full gap-0 py-0 sm:grid-cols-2">
            <div className="relative h-44 sm:h-auto sm:min-h-60">
                {product.imageUrl && (
                    <Image
                        src={product.imageUrl}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover"
                    />
                )}
            </div>

            <div className="flex flex-col items-start justify-center gap-2 p-4 md:p-6">
                {product.discountPercent !== null && (
                    <Badge>{t("saving", { percent: product.discountPercent })}</Badge>
                )}
                {product.upcomingDiscountPercent !== null && (
                    <Badge className="bg-warning">
                        <Clock aria-hidden="true" />
                        {t("upcoming", { percent: product.upcomingDiscountPercent })}
                    </Badge>
                )}
                <h3 className="text-xl leading-7.25 font-bold md:text-2xl md:leading-9">
                    {(isEnglish && product.nameEn) || product.nameAr}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {(isEnglish && product.descriptionEn) || product.descriptionAr}
                </p>
                <ComboContents product={product} />
                <div className="flex flex-wrap items-center gap-2 text-lg font-bold text-secondary-foreground">
                    <ProductPrice product={product} />
                </div>
                <Link
                    href={`/products/${product.slug}`}
                    onNavigate={(event) => {
                        event.preventDefault();
                        openProduct(product.slug);
                    }}
                    className={cn(buttonVariants(), "mt-1")}
                >
                    {t("order")}
                </Link>
            </div>
        </Card>
    );
}
