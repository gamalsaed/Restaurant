"use client";

import { Clock, UtensilsCrossed } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useContext, useState } from "react";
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
    const [brokenUrl, setBrokenUrl] = useState<string>();

    return (
        <Card className="grid h-full gap-0 border-transparent bg-primary-hover py-0 text-cream sm:grid-cols-2">
            <div className="relative h-44 sm:h-auto sm:min-h-60">
                {product.imageUrl && product.imageUrl !== brokenUrl ? (
                    <Image
                        src={product.imageUrl}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                        className="object-cover"
                        onError={() => setBrokenUrl(product.imageUrl ?? undefined)}
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                        <UtensilsCrossed aria-hidden="true" className="size-8" />
                    </div>
                )}
            </div>

            {/* The parts inside pick their colors for a white card, here they get light ones */}
            <div className="flex min-w-0 flex-col items-start justify-center gap-2.5 p-5 [--muted-foreground:var(--cream)] [--secondary-foreground:var(--sun)] md:p-8">
                {product.discountPercent !== null && (
                    <Badge className="bg-sun text-foreground">{t("saving", { percent: product.discountPercent })}</Badge>
                )}
                {product.upcomingDiscountPercent !== null && (
                    <Badge className="bg-warning">
                        <Clock aria-hidden="true" />
                        {t("upcoming", { percent: product.upcomingDiscountPercent })}
                    </Badge>
                )}
                <h3 className="text-[28px] leading-10 font-black wrap-anywhere text-white md:text-4xl md:leading-13">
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
                    className={cn(buttonVariants(), "mt-1 bg-sun font-extrabold text-foreground hover:bg-cream active:bg-cream max-sm:w-full")}
                >
                    {t("order")}
                </Link>
            </div>
        </Card>
    );
}
