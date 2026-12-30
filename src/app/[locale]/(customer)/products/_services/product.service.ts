import "server-only";

import { cacheLife } from "next/cache";
import { findMenuCategories, findMenuProducts, hasDatabaseMenu } from "@/shared/_services/menu.service";
import type { Category, Menu, Product, ProductExtra, ProductVariant, SampleProduct } from "../_types/product.types";

// Sample data, only for a database with no menu yet

const categories: Category[] = [
    { slug: "combos", nameAr: "وجبات كومبو", nameEn: "Combos" },
    { slug: "kebda", nameAr: "الكبدة", nameEn: "Liver" },
    { slug: "hawawshi", nameAr: "الحواوشي", nameEn: "Hawawshi" },
    { slug: "sandwiches", nameAr: "السندوتشات", nameEn: "Sandwiches" },
    { slug: "plates", nameAr: "الأطباق", nameEn: "Plates" },
    { slug: "pasta", nameAr: "المكرونات", nameEn: "Pasta" },
    { slug: "by-kilo", nameAr: "البيع بالكيلو", nameEn: "By the kilo" },
    { slug: "sides", nameAr: "الإضافات", nameEn: "Sides" },
];

// All prices here are made up

const extras = {
    tahini: { slug: "extra-tahini", nameAr: "طحينة", nameEn: "Tahini", price: 5 },
    pickles: { slug: "extra-pickles", nameAr: "مخلل", nameEn: "Pickles", price: 5 },
    hotSauce: { slug: "extra-hot-sauce", nameAr: "شطة", nameEn: "Hot sauce", price: 5 },
    garlicSauce: { slug: "extra-garlic-sauce", nameAr: "تومية", nameEn: "Garlic sauce", price: 10 },
    bbqSauce: { slug: "extra-bbq-sauce", nameAr: "صوص باربكيو", nameEn: "BBQ sauce", price: 10 },
    tomatoSauce: { slug: "extra-tomato-sauce", nameAr: "صلصة زيادة", nameEn: "Extra tomato sauce", price: 5 },
    cheese: { slug: "extra-cheese", nameAr: "جبنة", nameEn: "Cheese", price: 15 },
    fries: { slug: "extra-fries", nameAr: "بطاطس", nameEn: "Fries", price: 20 },
    salad: { slug: "extra-salad", nameAr: "سلطة", nameEn: "Salad", price: 10 },
    bread: { slug: "extra-bread", nameAr: "عيش بلدي", nameEn: "Baladi bread", price: 5 },
    friedOnion: { slug: "extra-fried-onion", nameAr: "بصل محمّر", nameEn: "Fried onion", price: 10 },
    chickpeas: { slug: "extra-chickpeas", nameAr: "حمص", nameEn: "Chickpeas", price: 10 },
} satisfies Record<string, ProductExtra>;

function option(id: string, nameAr: string, nameEn: string, price: number): ProductVariant {
    return { id, nameAr, nameEn, price, imageUrl: null, priceVerified: true, isAvailable: true };
}

function breads(fino: number, kaiser: number, baladi: number) {
    return {
        pricingType: "VARIANT",
        variantType: "BREAD",
        variants: [
            option("fino", "فينو", "Fino", fino),
            option("kaiser", "كيزر", "Kaiser", kaiser),
            option("baladi", "بلدي", "Baladi", baladi),
        ],
    } satisfies Partial<Product>;
}

function sizes(small: number, medium: number, large: number) {
    return {
        pricingType: "VARIANT",
        variantType: "SIZE",
        variants: [
            option("small", "صغير", "Small", small),
            option("medium", "وسط", "Medium", medium),
            option("large", "كبير", "Large", large),
        ],
    } satisfies Partial<Product>;
}

function otherOptions(...variants: ProductVariant[]) {
    return { pricingType: "VARIANT", variantType: "OTHER", variants } satisfies Partial<Product>;
}

const sampleProducts: SampleProduct[] = [
    // A combo is a normal product. Its price is the total of what's inside before the discount
    {
        slug: "combo-hawawshi",
        category: { slug: "combos" },
        nameAr: "كومبو الحواوشي",
        nameEn: "Hawawshi combo",
        descriptionAr: "2 حواوشي عادي + بطاطس وسط",
        descriptionEn: "2 regular hawawshi + medium fries",
        imageUrl: "/images/products/hawawshi.jpg",
        basePrice: 200,
        discountPercent: 20,
        // 3:08 pm Egypt time
        discountStartsAt: new Date("2026-12-27T15:08:00+02:00"),
        extras: [extras.tahini, extras.pickles, extras.cheese],
    },
    {
        slug: "combo-family",
        category: { slug: "combos" },
        nameAr: "كومبو العيلة",
        nameEn: "Family combo",
        descriptionAr: "مشكل البيضا كبير + 2 سلطة خضرا + حمص بالطحينة",
        descriptionEn: "Large mixed plate + 2 green salads + hummus",
        imageUrl: "/images/products/plate.jpg",
        basePrice: 450,
        discountPercent: 20,
        extras: [extras.tahini, extras.pickles, extras.bread],
    },
    {
        slug: "combo-burger",
        category: { slug: "combos" },
        nameAr: "كومبو البرجر",
        nameEn: "Burger combo",
        descriptionAr: "2 برجر قطعة لحمة + بطاطس وسط + حلقات بصل",
        descriptionEn: "2 single burgers + medium fries + onion rings",
        imageUrl: "/images/products/burger-single.jpg",
        basePrice: 265,
        discountPercent: 15,
        extras: [extras.cheese, extras.pickles, extras.bbqSauce],
    },
    {
        slug: "combo-grill",
        category: { slug: "combos" },
        nameAr: "كومبو المشاوي",
        nameEn: "Grill combo",
        descriptionAr: "طبق كباب وسط + شيش طاووق وسط + سلطة خضرا",
        descriptionEn: "Medium kebab plate + medium shish tawook + green salad",
        imageUrl: "/images/products/kebab-plate.jpg",
        basePrice: 445,
        discountPercent: 20,
        extras: [extras.tahini, extras.garlicSauce, extras.bread],
    },
    {
        slug: "kebda",
        category: { slug: "kebda" },
        nameAr: "كبدة إسكندراني",
        nameEn: "Alexandrian liver",
        descriptionAr: "كبدة إسكندراني مع فلفل وتتبيلة مصرية",
        descriptionEn: "Alexandrian-style liver with peppers",
        isFeatured: true,
        ...breads(55, 60, 50),
        extras: [extras.tahini, extras.pickles, extras.hotSauce, extras.fries],
    },
    {
        slug: "sogoq",
        category: { slug: "sandwiches" },
        nameAr: "سجق",
        nameEn: "Egyptian sausage",
        descriptionAr: "سجق مصري متشوح مع فلفل وبصل",
        descriptionEn: "Egyptian sausage with peppers and onion",
        isFeatured: true,
        ...breads(50, 55, 45),
        extras: [extras.tahini, extras.pickles, extras.hotSauce, extras.cheese],
    },
    {
        slug: "hawawshi",
        category: { slug: "hawawshi" },
        nameAr: "حواوشي",
        nameEn: "Hawawshi",
        descriptionAr: "عيش محمّص ومحشي لحمة متبّلة",
        descriptionEn: "Toasted bread with seasoned minced beef",
        isFeatured: true,
        ...otherOptions(option("regular", "عادي", "Regular", 60), option("spicy", "حار", "Spicy", 60)),
        extras: [extras.tahini, extras.pickles, extras.cheese, extras.salad],
    },
    {
        slug: "kebda-onion",
        discountPercent: 20,
        category: { slug: "kebda" },
        nameAr: "كبدة بالبصل",
        nameEn: "Liver with onions",
        descriptionAr: "كبدة بلدي متشوحة مع بصل",
        descriptionEn: "Beef liver cooked with onions",
        ...sizes(90, 130, 170),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "kebda-plate",
        category: { slug: "kebda" },
        nameAr: "طبق كبدة",
        nameEn: "Liver plate",
        descriptionAr: "كبدة مع بطاطس محمّرة وسلطة",
        descriptionEn: "Liver with fries and salad",
        ...sizes(100, 140, 180),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.hotSauce],
    },
    {
        slug: "kebda-chicken",
        category: { slug: "kebda" },
        nameAr: "كبدة فراخ",
        nameEn: "Chicken liver",
        descriptionAr: "كبدة فراخ متشوحة مع بصل أخضر",
        descriptionEn: "Chicken liver tossed with spring onions",
        ...sizes(80, 115, 150),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "kebda-gizzards",
        category: { slug: "kebda" },
        nameAr: "كبد وقوانص",
        nameEn: "Liver and gizzards",
        descriptionAr: "كبدة وقوانص فراخ مع فلفل حار وليمون",
        descriptionEn: "Chicken liver and gizzards with hot pepper and lime",
        ...sizes(75, 110, 145),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.hotSauce],
    },
    {
        slug: "hawawshi-cheese",
        category: { slug: "hawawshi" },
        nameAr: "حواوشي بالجبنة",
        nameEn: "Cheese hawawshi",
        descriptionAr: "عيش محمّص محشي لحمة وجبنة سايحة",
        descriptionEn: "Toasted bread with beef and melted cheese",
        ...otherOptions(option("regular", "عادي", "Regular", 75), option("spicy", "حار", "Spicy", 75)),
        extras: [extras.tahini, extras.pickles, extras.cheese, extras.salad],
    },
    {
        slug: "hawawshi-iskandarani",
        category: { slug: "hawawshi" },
        nameAr: "حواوشي إسكندراني",
        nameEn: "Alexandrian hawawshi",
        descriptionAr: "عجينة طرية محشية لحمة وبصل وفلفل",
        descriptionEn: "Soft dough filled with beef, onion and pepper",
        ...sizes(65, 90, 120),
        extras: [extras.tahini, extras.pickles, extras.hotSauce, extras.salad],
    },
    {
        slug: "kebab-sandwich",
        discountPercent: 15,
        category: { slug: "sandwiches" },
        nameAr: "ساندوتش كباب",
        nameEn: "Kebab sandwich",
        descriptionAr: "كباب مشوي مع بطاطس وخضار",
        descriptionEn: "Grilled kebab with fries and vegetables",
        ...breads(85, 90, 80),
        extras: [extras.tahini, extras.pickles, extras.cheese, extras.fries],
    },
    {
        slug: "shawarma-chicken",
        discountPercent: 15,
        category: { slug: "sandwiches" },
        nameAr: "شاورما فراخ",
        nameEn: "Chicken shawarma",
        descriptionAr: "شاورما فراخ مع بطاطس وبصل",
        descriptionEn: "Chicken shawarma with fries and onion",
        ...sizes(65, 85, 105),
        extras: [extras.garlicSauce, extras.pickles, extras.cheese, extras.fries],
    },
    {
        slug: "burger",
        discountPercent: 10,
        category: { slug: "sandwiches" },
        nameAr: "برجر لحمة",
        nameEn: "Beef burger",
        descriptionAr: "برجر لحمة مشوي مع جبنة وخضار",
        descriptionEn: "Grilled beef burger with cheese and vegetables",
        ...otherOptions(
            option("single", "قطعة لحمة", "Single patty", 95),
            option("double", "قطعتين لحمة", "Double patty", 140),
        ),
        extras: [extras.cheese, extras.pickles, extras.bbqSauce, extras.fries],
    },
    {
        slug: "crispy-chicken",
        category: { slug: "sandwiches" },
        nameAr: "ساندوتش بانيه",
        nameEn: "Crispy chicken sandwich",
        descriptionAr: "فراخ مقرمشة مع كول سلو وصوص",
        descriptionEn: "Crispy chicken with coleslaw and sauce",
        ...otherOptions(option("regular", "عادي", "Regular", 85), option("spicy", "حار", "Spicy", 85)),
        extras: [extras.cheese, extras.garlicSauce, extras.bbqSauce, extras.fries],
    },
    {
        slug: "plate",
        category: { slug: "plates" },
        nameAr: "مشكل البيضا",
        nameEn: "El Beida mixed plate",
        descriptionAr: "تشكيلة من أطباق البيضا",
        descriptionEn: "A mix of El Beida favorites",
        ...sizes(180, 260, 340),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "kebab-plate",
        category: { slug: "plates" },
        nameAr: "طبق كباب",
        nameEn: "Kebab plate",
        descriptionAr: "أسياخ كباب مع بطاطس وطماطم",
        descriptionEn: "Kebab skewers with fries and tomato",
        ...sizes(170, 240, 320),
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "grilled-chicken",
        discountPercent: 10,
        category: { slug: "plates" },
        nameAr: "فراخ مشوية",
        nameEn: "Grilled chicken",
        descriptionAr: "صدور فراخ مشوية مع خضار",
        descriptionEn: "Grilled chicken breast with vegetables",
        ...otherOptions(
            option("two-pieces", "قطعتين", "2 pieces", 130),
            option("four-pieces", "4 قطع", "4 pieces", 240),
        ),
        extras: [extras.garlicSauce, extras.pickles, extras.bread, extras.fries],
    },
    {
        slug: "shish-tawook",
        category: { slug: "plates" },
        nameAr: "شيش طاووق",
        nameEn: "Shish tawook",
        descriptionAr: "مكعبات فراخ متبّلة ومشوية مع فلفل وبصل",
        descriptionEn: "Marinated chicken cubes grilled with peppers and onion",
        ...sizes(120, 170, 220),
        extras: [extras.garlicSauce, extras.pickles, extras.bread, extras.fries],
    },
    {
        slug: "koshary",
        discountPercent: 20,
        category: { slug: "plates" },
        nameAr: "كشري",
        nameEn: "Koshary",
        descriptionAr: "رز وعدس ومكرونة مع صلصة وبصل محمّر",
        descriptionEn: "Rice, lentils and pasta with tomato sauce and fried onion",
        ...sizes(30, 45, 60),
        extras: [extras.tomatoSauce, extras.hotSauce, extras.friedOnion, extras.chickpeas],
    },
    {
        slug: "pasta",
        category: { slug: "pasta" },
        nameAr: "مكرونة بالصلصة",
        nameEn: "Pasta with tomato sauce",
        descriptionAr: "مكرونة بصلصة مصرية",
        descriptionEn: "Pasta with an Egyptian-style sauce",
        ...sizes(60, 80, 100),
        extras: [extras.tomatoSauce, extras.hotSauce, extras.cheese],
    },
    {
        slug: "pasta-bechamel",
        discountPercent: 20,
        category: { slug: "pasta" },
        nameAr: "مكرونة بالبشاميل",
        nameEn: "Bechamel pasta",
        descriptionAr: "مكرونة في الفرن باللحمة المفرومة والبشاميل",
        descriptionEn: "Baked pasta with minced beef and bechamel",
        ...sizes(75, 100, 130),
        extras: [extras.cheese, extras.tomatoSauce, extras.hotSauce],
    },
    {
        slug: "pasta-chicken",
        category: { slug: "pasta" },
        nameAr: "مكرونة بالفراخ",
        nameEn: "Chicken pasta",
        descriptionAr: "مكرونة بصوص كريمة وقطع فراخ",
        descriptionEn: "Pasta with cream sauce and chicken",
        ...sizes(85, 115, 145),
        extras: [extras.cheese, extras.garlicSauce, extras.hotSauce],
    },
    {
        slug: "pasta-sogoq",
        category: { slug: "pasta" },
        nameAr: "مكرونة بالسجق",
        nameEn: "Sausage pasta",
        descriptionAr: "مكرونة بقطع السجق والطماطم",
        descriptionEn: "Pasta with sausage pieces and tomato",
        ...sizes(80, 110, 140),
        extras: [extras.tomatoSauce, extras.hotSauce, extras.cheese],
    },
    {
        slug: "kebab-kilo",
        discountPercent: 10,
        category: { slug: "by-kilo" },
        nameAr: "كباب بالكيلو",
        nameEn: "Kebab by the kilo",
        descriptionAr: "قطع لحمة متبّلة ومشوية على الفحم",
        descriptionEn: "Marinated beef pieces grilled over charcoal",
        pricingType: "WEIGHT",
        basePrice: 480,
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "mixed-grill-kilo",
        category: { slug: "by-kilo" },
        nameAr: "مشكل مشاوي بالكيلو",
        nameEn: "Mixed grill by the kilo",
        descriptionAr: "كفتة وكباب وفراخ على الفحم",
        descriptionEn: "Charcoal-grilled kofta, kebab and chicken",
        pricingType: "WEIGHT",
        basePrice: 440,
        extras: [extras.tahini, extras.garlicSauce, extras.bread, extras.salad],
    },
    {
        slug: "lamb-chops-kilo",
        category: { slug: "by-kilo" },
        nameAr: "ريش ضاني بالكيلو",
        nameEn: "Lamb chops by the kilo",
        descriptionAr: "ريش ضاني طازة جاهزة على التسوية",
        descriptionEn: "Fresh lamb chops, ready to cook",
        pricingType: "WEIGHT",
        basePrice: 620,
        extras: [extras.tahini, extras.pickles, extras.bread, extras.salad],
    },
    {
        slug: "fries",
        category: { slug: "sides" },
        nameAr: "بطاطس",
        nameEn: "French fries",
        descriptionAr: "بطاطس محمّرة ومقرمشة",
        descriptionEn: "Golden, crispy fries",
        ...sizes(30, 40, 50),
        extras: [extras.cheese, extras.garlicSauce, extras.bbqSauce],
    },
    {
        slug: "chicken-strips",
        category: { slug: "sides" },
        nameAr: "استربس فراخ",
        nameEn: "Chicken strips",
        descriptionAr: "أصابع فراخ مقرمشة مع صوص",
        descriptionEn: "Crispy chicken strips with a dip",
        ...otherOptions(
            option("five-pieces", "5 قطع", "5 pieces", 80),
            option("ten-pieces", "10 قطع", "10 pieces", 145),
        ),
        extras: [extras.garlicSauce, extras.bbqSauce, extras.cheese, extras.fries],
    },
    {
        slug: "onion-rings",
        category: { slug: "sides" },
        nameAr: "حلقات بصل",
        nameEn: "Onion rings",
        descriptionAr: "حلقات بصل مقرمشة",
        descriptionEn: "Crispy fried onion rings",
        basePrice: 35,
        extras: [extras.garlicSauce, extras.bbqSauce, extras.cheese],
    },
    {
        slug: "hummus",
        category: { slug: "sides" },
        nameAr: "حمص بالطحينة",
        nameEn: "Hummus",
        descriptionAr: "حمص بالطحينة وزيت الزيتون",
        descriptionEn: "Chickpeas with tahini and olive oil",
        basePrice: 40,
        extras: [extras.bread, extras.hotSauce, extras.pickles],
    },
    {
        slug: "salad",
        category: { slug: "sides" },
        nameAr: "سلطة خضرا",
        nameEn: "Green salad",
        descriptionAr: "خضار طازة مع جبنة بيضا وزيتون",
        descriptionEn: "Fresh vegetables with white cheese and olives",
        basePrice: 35,
        extras: [extras.cheese, extras.pickles, extras.bread],
    },
];

// Options with their own photo, the others show the product photo
const optionPhotos = [
    "kebda-kaiser",
    "kebda-baladi",
    "sogoq-kaiser",
    "sogoq-baladi",
    "kebab-sandwich-fino",
    "kebab-sandwich-kaiser",
    "kebab-sandwich-baladi",
    "burger-single",
];

const products: Product[] = sampleProducts.map((product) => ({
    imageUrl: `/images/products/${product.slug}.jpg`,
    pricingType: "FIXED",
    variantType: null,
    priceVerified: true,
    basePrice: null,
    discountPercent: null,
    discountStartsAt: null,
    discountEndsAt: null,
    extras: [],
    isFeatured: false,
    isSample: true,
    ...product,
    variants: (product.variants ?? []).map((variant) => {
        const photo = `${product.slug}-${variant.id}`;
        return optionPhotos.includes(photo) ? { ...variant, imageUrl: `/images/products/${photo}.jpg` } : variant;
    }),
}));

export const sampleMenu: Menu = { products, categories };

// next/image only takes our own files, any other address would break the whole page
const getLocalImage = (url: string | null) => (url && /^\/(?!\/)/.test(url) ? url : null);

async function getDatabaseProducts(): Promise<Product[]> {
    const rows = await findMenuProducts({ status: "PUBLISHED", isAvailable: true, category: { isActive: true } });

    // Field by field, because all of this reaches the browser
    return rows.map((row) => ({
        slug: row.slug,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        descriptionAr: row.descriptionAr,
        descriptionEn: row.descriptionEn,
        imageUrl: getLocalImage(row.imageUrl),
        pricingType: row.pricingType,
        variantType: row.variantType,
        priceVerified: row.priceVerified,
        // A price nobody confirmed stays on the server
        basePrice: row.priceVerified ? row.basePrice : null,
        isFeatured: row.isFeatured,
        discountPercent: row.discountPercent,
        discountStartsAt: row.discountStartsAt,
        discountEndsAt: row.discountEndsAt,
        category: { slug: row.category.slug },
        variants: row.variants.map((variant) => ({
            id: variant.id,
            nameAr: variant.nameAr,
            nameEn: variant.nameEn,
            price: variant.priceVerified ? variant.price : null,
            priceVerified: variant.priceVerified,
            isAvailable: variant.isAvailable,
            imageUrl: null,
        })),
        extras: row.extras.flatMap(({ slug, nameAr, nameEn, price, isAvailable }) =>
            isAvailable && price !== null ? [{ slug, nameAr, nameEn, price }] : [],
        ),
    }));
}

// What the customer sees. Checkout and reorder read the database again, without this cache
export async function getMenu(): Promise<Menu> {
    "use cache";
    // Like "minutes", but a quiet site can't show a price older than five minutes
    cacheLife({ stale: 300, revalidate: 60, expire: 300 });

    if (!(await hasDatabaseMenu())) {
        // The sample prices are made up, so the real site shows an empty menu instead
        return process.env.NODE_ENV === "production" ? { products: [], categories: [] } : sampleMenu;
    }

    const [products, menuCategories] = await Promise.all([getDatabaseProducts(), findMenuCategories()]);
    return { products, categories: menuCategories };
}

export async function getProducts(): Promise<Product[]> {
    return (await getMenu()).products;
}

// Cached for about a minute, the browser moves it forward by itself
export async function getServerTime() {
    "use cache";
    cacheLife("minutes");

    return Date.now();
}
