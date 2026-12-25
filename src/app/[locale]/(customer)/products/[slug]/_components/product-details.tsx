import { TriangleAlert, UtensilsCrossed } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { categories, products } from "../../../_services/product.service";
import type { ProductDetailsProps } from "../../../_types/product.types";
import { ProductForm } from "./product-form";

export async function ProductDetails({ slug }: ProductDetailsProps) {
    const product = products.find((product) => product.slug === slug);
    if (!product) notFound();

    const t = await getTranslations("ProductPage");
    const isEnglish = (await getLocale()) === "en";

    const name = (isEnglish && product.nameEn) || product.nameAr;
    const description = (isEnglish && product.descriptionEn) || product.descriptionAr;
    const category = categories.find(({ slug }) => slug === product.category.slug);
    const hasPrice =
        product.pricingType === "VARIANT"
            ? product.variants.some((variant) => variant.priceVerified)
            : product.priceVerified;

    return (
        // The design keeps the photo on the left in both languages
        <div className="mt-2 grid items-start gap-3 md:mt-4 md:grid-cols-[3fr_4fr] md:gap-5 md:rtl:grid-cols-[4fr_3fr]">
            <div className="relative h-44 overflow-hidden rounded-xl md:h-80 md:rtl:order-last xl:h-110">
                {product.imageUrl ? (
                    <Image
                        src={product.imageUrl}
                        alt={name}
                        fill
                        preload
                        sizes="(min-width: 768px) 43vw, 100vw"
                        className="object-cover"
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                        <UtensilsCrossed aria-hidden="true" className="size-10" />
                    </div>
                )}
            </div>

            <Card className="gap-0 p-4 md:p-6">
                {category && (
                    <p className="text-xs leading-4.25 font-bold text-primary">
                        {(isEnglish && category.nameEn) || category.nameAr}
                    </p>
                )}
                <h1 className="mt-1.5 text-[28px] leading-10.25 font-bold md:text-[40px] md:leading-14.5">
                    {name}
                </h1>
                <p className="mt-1.5 text-[15px] leading-5.5 text-muted-foreground">{description}</p>

                <ProductForm product={product} />

                {!hasPrice && (
                    <>
                        {/* Always on the page, so it isn't announced as an urgent alert */}
                        <Alert role="note" className="mt-5">
                            <TriangleAlert aria-hidden="true" className="text-primary" />
                            <AlertDescription>{t("pendingNotice")}</AlertDescription>
                        </Alert>
                        <Link href="/#menu" className={cn(buttonVariants(), "mt-3.5 w-full")}>
                            {t("backToMenu")}
                        </Link>
                    </>
                )}
            </Card>
        </div>
    );
}
