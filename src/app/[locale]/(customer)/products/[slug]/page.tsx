import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import { getProducts } from "../_services/product.service";
import { ProductDetails } from "./_components/product-details";
import { ProductDetailsSkeleton } from "./_components/product-details-skeleton";

// Builds the known product pages ahead of time so they open fast
export async function generateStaticParams() {
    const params = (await getProducts()).map(({ slug }) => ({ slug }));
    // Next.js refuses to build with an empty list, like on a new database. No product has this slug, so it's a 404
    return params.length > 0 ? params : [{ slug: "__placeholder__" }];
}

export async function generateMetadata({
    params,
}: PageProps<"/[locale]/products/[slug]">): Promise<Metadata> {
    const { slug } = await params;
    const product = (await getProducts()).find((product) => product.slug === slug);
    if (!product) return {};

    const t = await getTranslations("ProductPage");
    const isEnglish = (await getLocale()) === "en";

    return {
        title: t("metaTitle", { name: (isEnglish && product.nameEn) || product.nameAr }),
        description: (isEnglish && product.descriptionEn) || product.descriptionAr,
    };
}

export default async function ProductPage({ params }: PageProps<"/[locale]/products/[slug]">) {
    const t = await getTranslations("ProductPage");

    return (
        <div className="px-4 py-4 md:px-7 md:py-8 xl:px-14">
            <Link href="/menu" className={cn(buttonVariants({ variant: "link" }), "px-0")}>
                <ArrowRight aria-hidden="true" className="size-4.5 ltr:rotate-180" />
                {t("backToMenu")}
            </Link>

            {/* The page opens right away, and only the product waits for its slug */}
            <Suspense fallback={<ProductDetailsSkeleton />}>
                {params.then(({ slug }) => (
                    <ProductDetails slug={slug} />
                ))}
            </Suspense>
        </div>
    );
}
