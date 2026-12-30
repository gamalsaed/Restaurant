// The menu the tests order from, saved in the test database. Every price here is made up.
// Ids come from the database, so tests read them from what these functions return
import { prisma } from "./helpers.mjs";

export const addCategory = (slug, nameAr, nameEn, data = {}) =>
    prisma.category.create({ data: { slug, nameAr, nameEn, ...data } });

// Published, available and confirmed unless the data says otherwise.
// Each choice comes back as its id under its own key, like burger.double
export async function addProduct(category, { slug, variants = {}, extras = [], ...data }) {
    const { variants: rows, ...product } = await prisma.product.create({
        data: {
            sku: slug,
            slug,
            categoryId: category.id,
            pricingType: Object.keys(variants).length > 0 ? "VARIANT" : "FIXED",
            status: "PUBLISHED",
            isAvailable: true,
            priceVerified: true,
            ...data,
            variants: {
                create: Object.values(variants).map((variant, displayOrder) => ({
                    priceVerified: true, isAvailable: true, displayOrder, ...variant,
                })),
            },
            allowedExtras: { create: extras.map(({ id }, displayOrder) => ({ extraId: id, displayOrder })) },
        },
        include: { variants: true },
    });
    const ids = Object.entries(variants).map(([key, { nameAr }]) => [key, rows.find((row) => row.nameAr === nameAr).id]);
    return { ...product, ...Object.fromEntries(ids) };
}

const choice = (nameAr, nameEn, price, changes) => ({ nameAr, nameEn, price, ...changes });

// Fixed, variant and weight products, a discount, and extras that only some of them allow
export async function seedMenu() {
    const [kebda, hawawshi, sandwiches, byKilo, sides] = await Promise.all(
        [
            ["kebda", "الكبدة", "Liver"],
            ["hawawshi", "الحواوشي", "Hawawshi"],
            ["sandwiches", "السندوتشات", "Sandwiches"],
            ["by-kilo", "البيع بالكيلو", "By the kilo"],
            ["sides", "الإضافات", "Sides"],
        ].map(([slug, nameAr, nameEn], displayOrder) => addCategory(slug, nameAr, nameEn, { displayOrder })),
    );
    const menu = { categories: { kebda, hawawshi, sandwiches, byKilo, sides } };

    // An extra is a product of its own, sold as an add-on
    const addExtra = async (key, slug, nameAr, nameEn, basePrice, displayOrder) => {
        menu[key] = await addProduct(sides, { slug, nameAr, nameEn, basePrice, isAddon: true, displayOrder });
    };
    await addExtra("tahini", "extra-tahini", "طحينة", "Tahini", 5, 1);
    await addExtra("pickles", "extra-pickles", "مخلل", "Pickles", 5, 2);
    await addExtra("hotSauce", "extra-hot-sauce", "شطة", "Hot sauce", 5, 3);
    await addExtra("cheese", "extra-cheese", "جبنة", "Cheese", 15, 4);
    await addExtra("fries", "extra-fries", "بطاطس", "Fries", 20, 5);
    await addExtra("salad", "extra-salad", "سلطة", "Salad", 10, 6);
    await addExtra("bread", "extra-bread", "عيش بلدي", "Baladi bread", 5, 7);
    const { tahini, pickles, hotSauce, cheese, fries, salad, bread } = menu;

    menu.hawawshi = await addProduct(hawawshi, {
        slug: "hawawshi", nameAr: "حواوشي", nameEn: "Hawawshi", variantType: "OTHER", isFeatured: true,
        variants: { regular: choice("عادي", "Regular", 60), spicy: choice("حار", "Spicy", 60) },
        extras: [tahini, pickles, cheese, salad],
    });
    menu.kebda = await addProduct(kebda, {
        slug: "kebda", nameAr: "كبدة إسكندراني", nameEn: "Alexandrian liver", variantType: "BREAD", isFeatured: true,
        variants: {
            fino: choice("فينو", "Fino", 55),
            kaiser: choice("كيزر", "Kaiser", 60),
            baladi: choice("بلدي", "Baladi", 50),
        },
        extras: [tahini, pickles, hotSauce, fries],
    });
    menu.lamb = await addProduct(byKilo, {
        slug: "lamb-chops-kilo", nameAr: "ريش ضاني بالكيلو", nameEn: "Lamb chops by the kilo",
        pricingType: "WEIGHT", basePrice: 620, extras: [tahini, pickles, bread, salad],
    });
    menu.hummus = await addProduct(sides, {
        slug: "hummus", nameAr: "حمص بالطحينة", nameEn: "Hummus", basePrice: 40, extras: [bread, hotSauce, pickles],
    });
    menu.burger = await addProduct(sandwiches, {
        slug: "burger", nameAr: "برجر لحمة", nameEn: "Beef burger", variantType: "OTHER", discountPercent: 10,
        variants: { single: choice("قطعة لحمة", "Single patty", 95), double: choice("قطعتين لحمة", "Double patty", 140) },
        extras: [cheese, pickles, fries],
    });
    return menu;
}

// Everything the database can use to keep something from being sold
export async function addProductsThatCantBeOrdered(menu) {
    const { sides, sandwiches } = menu.categories;
    const hidden = await addCategory("hidden", "مخفي", "Hidden", { isActive: false, displayOrder: 9 });
    const fixed = (category, slug, data) => addProduct(category, { slug, nameAr: slug, basePrice: 30, ...data });

    const off = {
        draft: await fixed(sides, "draft-dish", { status: "DRAFT", displayOrder: 20 }),
        archived: await fixed(sides, "archived-dish", { status: "ARCHIVED", displayOrder: 21 }),
        soldOut: await fixed(sides, "sold-out", { isAvailable: false, displayOrder: 22 }),
        inHiddenCategory: await fixed(hidden, "hidden-dish", {}),
        // On the menu, but without a price yet
        unpriced: await fixed(sides, "unpriced", { priceVerified: false, displayOrder: 23 }),
        extras: {
            soldOut: await fixed(sides, "extra-sold-out", { isAddon: true, isAvailable: false }),
            unpriced: await fixed(sides, "extra-unpriced", { isAddon: true, priceVerified: false, displayOrder: 24 }),
            // Linked, but never marked as an add-on
            notAddon: await fixed(sides, "not-an-extra", { displayOrder: 25 }),
            hidden: await fixed(hidden, "extra-hidden", { isAddon: true }),
        },
    };
    off.shawarma = await addProduct(sandwiches, {
        slug: "shawarma", nameAr: "شاورما", nameEn: "Shawarma", variantType: "SIZE", displayOrder: 1,
        variants: {
            small: choice("صغير", "Small", 45),
            large: choice("كبير", "Large", 70, { isAvailable: false }),
            family: choice("عائلي", "Family", 120, { priceVerified: false }),
            old: choice("قديم", "Old", 20, { archivedAt: new Date() }),
        },
        extras: [menu.tahini, ...Object.values(off.extras)],
    });
    return off;
}
