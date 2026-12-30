import { getLocale } from "next-intl/server";
import Image from "next/image";
import { getCategories, getProducts } from "@/app/[locale]/(customer)/products/_services/product.service";
import { Link } from "@/i18n/navigation";

export async function CategoryLinks() {
    const isEnglish = (await getLocale()) === "en";
    const products = await getProducts();
    const categories = await getCategories();

    return (
        <ul className="grid grid-cols-4 gap-x-2.5 gap-y-4 lg:grid-cols-8 lg:gap-4">
            {categories.map(({ slug, nameAr, nameEn }) => {
                // Categories have no photo of their own, so use the first dish
                const imageUrl = products.find((product) => product.category.slug === slug)?.imageUrl;

                return (
                    <li key={slug}>
                        <Link
                            href={`/menu?category=${slug}`}
                            className="group flex flex-col items-center gap-2 rounded-lg text-center text-xs font-bold outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                        >
                            <span className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted group-hover:border-primary">
                                {imageUrl && (
                                    <Image
                                        src={imageUrl}
                                        alt=""
                                        fill
                                        sizes="(min-width: 1024px) 12vw, 25vw"
                                        className="object-cover"
                                    />
                                )}
                            </span>
                            {(isEnglish && nameEn) || nameAr}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
