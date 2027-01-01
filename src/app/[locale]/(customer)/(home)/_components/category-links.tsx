import { getLocale } from "next-intl/server";
import { getMenu } from "@/app/[locale]/(customer)/products/_services/product.service";
import { Link } from "@/i18n/navigation";
import { HomeImage } from "@/shared/components/home/home-image";

export async function CategoryLinks() {
    const isEnglish = (await getLocale()) === "en";
    const { products, categories } = await getMenu();

    return (
        <ul className="flex flex-wrap justify-center gap-3 md:gap-5">
            {categories.map(({ slug, nameAr, nameEn }) => {
                // Categories have no photo of their own, so use the first dish
                const imageUrl = products.find((product) => product.category.slug === slug)?.imageUrl;

                return (
                    <li key={slug} className="w-[calc((100%-1.5rem)/3)] max-w-40 sm:w-32 lg:w-38">
                        <Link
                            href={`/menu?category=${slug}`}
                            className="group flex flex-col items-center gap-2 rounded-lg text-center text-sm font-extrabold outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:text-base"
                        >
                            <span className="relative block aspect-square w-full overflow-hidden rounded-full border-4 border-sun transition-colors group-hover:border-primary motion-reduce:transition-none">
                                <HomeImage
                                    image={imageUrl ? { url: imageUrl, alt: "" } : undefined}
                                    sizes="(min-width: 640px) 160px, 33vw"
                                />
                            </span>
                            <span className="max-w-full wrap-anywhere">{(isEnglish && nameEn) || nameAr}</span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
