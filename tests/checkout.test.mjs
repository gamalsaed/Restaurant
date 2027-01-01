import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { load, stop } from "./setup.mjs";
import { addAddress, addZone, prisma, signUp } from "./helpers.mjs";
import { addProductsThatCantBeOrdered, seedMenu } from "./fixtures.mjs";

const { validateAndPriceCheckout } = await load("shared/_services/checkout.service.ts");
const { getCheckoutProducts } = await load("shared/_services/checkout-catalog.service.ts");
const { checkoutInputSchema } = await load("shared/_schemas/checkout.schema.ts");
const { priceCheckout } = await load("shared/_utils/checkout-pricing.utils.ts");
const { handleApiError } = await load("lib/api-error.ts");
const { CheckoutError } = await load("shared/_utils/service-error.utils.ts");
const { getProducts } = await load("app/[locale]/(customer)/products/_services/product.service.ts");
const { applyDiscount, checkDiscount, supportedWeights } = await load("app/[locale]/(customer)/products/_utils/product.utils.ts");
const { getCartLines, getCartTotal, getUnitPrice } = await load("app/[locale]/(customer)/cart/_utils/cart.utils.ts");

after(() => stop(prisma));

const phoneNumber = "01012345678";
let customer, addressId, zone, menu, off;

before(async () => {
    menu = await seedMenu();
    off = await addProductsThatCantBeOrdered(menu);
    zone = await addZone(0, 10, 20.5);
    customer = await signUp({ phoneNumber });
    addressId = await addAddress(customer);
});

const cartItem = (changes) => ({
    productSlug: "hawawshi",
    variantId: menu.hawawshi.spicy,
    weightGrams: null,
    extraSlugs: [],
    customerNotes: null,
    quantity: 1,
    ...changes,
});
const input = (changes) => ({ addressId, buildingNumber: "12", items: [cartItem()], ...changes });
const checkout = (changes, customerId = customer.id, db) =>
    validateAndPriceCheckout({ customerId, input: input(changes) }, db);
const withItem = (changes) => checkout({ items: [cartItem(changes)] });

// ---------- Prices, with products made for each test ----------

const now = Date.parse("2026-01-10T12:00:00Z");
const extra = (slug, price, changes) => ({ slug, productId: `id-${slug}`, nameAr: slug, nameEn: null, price, isAvailable: true, ...changes });
const variant = (id, price, changes) => ({ id, variantId: id, nameAr: id, nameEn: null, price, priceVerified: true, isAvailable: true, ...changes });
const product = (changes) => ({
    slug: "food",
    productId: "id-food",
    nameAr: "أكل",
    nameEn: "Food",
    categoryNameAr: "قسم",
    pricingType: "FIXED",
    basePrice: 100,
    priceVerified: true,
    isAvailable: true,
    discountPercent: null,
    discountStartsAt: null,
    discountEndsAt: null,
    variants: [],
    extras: [extra("sauce", 15), extra("bread", 10), extra("lemon", 0.1), extra("salt", 0.2)],
    ...changes,
});
const byKilo = (changes) => product({ pricingType: "WEIGHT", basePrice: 320, ...changes });
const bySize = (...variants) => product({ pricingType: "VARIANT", basePrice: null, variants });
const food = (changes) => cartItem({ productSlug: "food", variantId: null, ...changes });
const price = (menuProduct, changes, fee = 0, at = now) => priceCheckout([food(changes)], [menuProduct], fee, at);
// Null when the problem is not about one item
const refused = (code, itemIndex = 0) => (error) => {
    assert.ok(error instanceof CheckoutError, String(error));
    assert.deepEqual([error.code, error.itemIndex ?? null], [code, itemIndex]);
    return true;
};

test("example 1: discount, extras, quantity and delivery", () => {
    const result = price(product({ discountPercent: 10 }), { extraSlugs: ["sauce"], quantity: 2 }, 20);
    assert.equal(result.items[0].unitPrice, "90.00");
    assert.equal(result.items[0].lineTotal, "210.00");
    assert.deepEqual([result.subtotal, result.deliveryFee, result.total], ["210.00", "20.00", "230.00"]);
});

test("example 2: a price per kilo", () => {
    const result = price(byKilo(), { weightGrams: 250, extraSlugs: ["bread"], quantity: 2 }, 25);
    assert.equal(result.items[0].unitPrice, "320.00");
    assert.equal(result.items[0].lineTotal, "180.00");
    assert.equal(result.total, "205.00");
});

test("a variant's price replaces the base price", () => {
    const menu = bySize(variant("small", 55), variant("large", 80));
    const { items } = price({ ...menu, discountPercent: 20 }, { variantId: "large", quantity: 3 });
    assert.deepEqual([items[0].unitPrice, items[0].lineTotal, items[0].variantNameAr], ["64.00", "192.00", "large"]);
});

test("every weight on the menu", () => {
    const totals = supportedWeights.map((weightGrams) => price(byKilo({ basePrice: 333, discountPercent: 10 }), { weightGrams }).total);
    // 299.7 becomes 300 for a kilo, and the weight comes after that
    assert.deepEqual(totals, ["75.00", "150.00", "300.00", "450.00"]);
    assert.equal(price(byKilo({ basePrice: 321 }), { weightGrams: 250 }).total, "80.25");
});

test("different kinds of products in one order", () => {
    const products = [product(), { ...byKilo(), slug: "meat" }, { ...bySize(variant("small", 55)), slug: "liver" }];
    const items = [
        food({ quantity: 2 }),
        food({ productSlug: "meat", weightGrams: 1500, extraSlugs: ["bread"] }),
        food({ productSlug: "liver", variantId: "small", quantity: 3 }),
    ];
    const result = priceCheckout(items, products, 12.75, now);
    assert.deepEqual(result.items.map(({ lineTotal }) => lineTotal), ["200.00", "490.00", "165.00"]);
    assert.deepEqual([result.subtotal, result.total], ["855.00", "867.75"]);
});

test("the same product stays in separate lines", () => {
    const items = [food(), food({ customerNotes: "No onions" }), food()];
    const result = priceCheckout(items, [product()], 0, now);
    assert.deepEqual(result.items.map(({ customerNotes }) => customerNotes), [null, "No onions", null]);
    assert.equal(result.total, "300.00");
});

test("a discount counts from its first moment until just before its last", () => {
    const start = now;
    const end = now + 60_000;
    const menu = product({ discountPercent: 10, discountStartsAt: new Date(start), discountEndsAt: new Date(end) });
    const totals = [start - 1, start, end - 1, end].map((at) => price(menu, {}, 0, at).total);
    assert.deepEqual(totals, ["100.00", "90.00", "90.00", "100.00"]);
});

test("a discount with one date or none", () => {
    const past = new Date(now - 1);
    const future = new Date(now + 1);
    const total = (dates) => price(product({ discountPercent: 25, ...dates }), {}).total;
    assert.equal(total({}), "75.00");
    assert.equal(total({ discountStartsAt: past }), "75.00");
    assert.equal(total({ discountStartsAt: future }), "100.00");
    assert.equal(total({ discountEndsAt: future }), "75.00");
    assert.equal(total({ discountEndsAt: past }), "100.00");
});

test("a discount never touches extras or delivery", () => {
    const result = price(product({ discountPercent: 100 }), { extraSlugs: ["sauce"] }, 20);
    assert.deepEqual([result.items[0].unitPrice, result.items[0].extras[0].unitPrice], ["0.00", "15.00"]);
    assert.equal(result.total, "35.00");
});

test("food prices become whole pounds, the way the menu shows them", () => {
    const unit = (basePrice, discountPercent) => price(product({ basePrice, discountPercent }), {}).items[0].unitPrice;
    assert.equal(unit(85, 10), "77.00"); // 76.5
    assert.equal(unit(55, 15), "47.00"); // 46.75
    assert.equal(unit(33, 10), "30.00"); // 29.7
    assert.equal(unit(12.5, null), "13.00");
    assert.equal(unit(12.49, null), "12.00");
});

test("the cart total and the order total are the same", () => {
    for (const basePrice of [100, 91, 91.75, 91.25, 0.4]) {
        for (const discountPercent of [null, 10, 15]) {
            for (const weightGrams of [null, ...supportedWeights]) {
                const item = food({ weightGrams, quantity: 3, extraSlugs: ["sauce"] });
                const menu = (weightGrams ? byKilo : product)({ basePrice, discountPercent });
                const lines = getCartLines([{ ...item, id: "1" }], [checkDiscount(menu, now)]);
                assert.equal(lines.length, 1);
                assert.equal(
                    getCartTotal(lines).toFixed(2),
                    priceCheckout([item], [menu], 0, now).total,
                    JSON.stringify({ basePrice, discountPercent, weightGrams }),
                );
            }
        }
    }
});

test("the menu's rounding matches exact whole-number math", () => {
    const wrong = [];
    for (let piasters = 0; piasters <= 60_000; piasters += 5) {
        for (let percent = 0; percent <= 100; percent++) {
            const exact = Math.floor((piasters * (100 - percent) + 5000) / 10_000);
            if (applyDiscount(piasters / 100, percent) !== exact) wrong.push([piasters, percent]);
        }
    }
    assert.deepEqual(wrong.slice(0, 5), []);
});

test("piasters add up without rounding errors", () => {
    const result = price(product({ basePrice: 1 }), { extraSlugs: ["lemon", "salt"], quantity: 3 }, 0.1);
    assert.deepEqual([result.subtotal, result.total], ["3.90", "4.00"]);
});

test("a total that the database can't hold is refused", () => {
    const most = 9_999_999_999;
    assert.equal(price(product({ basePrice: most }), {}, 0.99).total, "9999999999.99");
    assert.throws(() => price(product({ basePrice: most }), {}, 1), refused("INVALID_CHECKOUT_TOTAL", null));
    assert.throws(() => price(product({ basePrice: most }), { quantity: 2 }), refused("INVALID_CHECKOUT_TOTAL"));
    assert.throws(() => price(product({ basePrice: most + 0.99 }), {}), refused("INVALID_CHECKOUT_TOTAL"));
    assert.throws(
        () => priceCheckout([food(), food()], [product({ basePrice: most })], 0, now),
        refused("INVALID_CHECKOUT_TOTAL", null),
    );
    for (const fee of [-1, NaN, Infinity, 1.005]) {
        assert.throws(() => price(product(), {}, fee), refused("INVALID_CHECKOUT_TOTAL", null));
    }
});

test("a price that is missing, not confirmed or impossible is refused", () => {
    const unverified = refused("PRODUCT_PRICE_UNVERIFIED");
    for (const changes of [
        { basePrice: null },
        { priceVerified: false },
        { basePrice: -1 },
        { basePrice: NaN },
        { basePrice: 10.005 },
        { discountPercent: 101 },
        { discountPercent: -5 },
        { discountPercent: 12.5 },
    ]) {
        assert.throws(() => price(product(changes), {}), unverified, JSON.stringify(changes));
    }
    assert.throws(() => price(byKilo({ priceVerified: false }), { weightGrams: 250 }), unverified);
    assert.throws(() => price(bySize(variant("small", null)), { variantId: "small" }), unverified);
    assert.throws(() => price(bySize(variant("small", 50, { priceVerified: false })), { variantId: "small" }), unverified);
    assert.throws(() => price(product({ extras: [extra("sauce", null)] }), { extraSlugs: ["sauce"] }), unverified);
});

test("products, variants and extras the menu turned off are refused", () => {
    assert.throws(() => price(product({ isAvailable: false }), {}), refused("PRODUCT_UNAVAILABLE"));
    assert.throws(() => price(product({ categoryNameAr: null }), {}), refused("PRODUCT_UNAVAILABLE"));
    assert.throws(
        () => price(bySize(variant("small", 50, { isAvailable: false })), { variantId: "small" }),
        refused("VARIANT_UNAVAILABLE"),
    );
    assert.throws(
        () => price(product({ extras: [extra("sauce", 5, { isAvailable: false })] }), { extraSlugs: ["sauce"] }),
        refused("INVALID_EXTRA"),
    );
});

test("choices must fit the kind of product", () => {
    const size = bySize(variant("small", 50));
    assert.throws(() => price(product(), { variantId: "small" }), refused("INVALID_VARIANT"));
    assert.throws(() => price(product({ variants: [variant("small", 1)] }), { variantId: "small" }), refused("INVALID_VARIANT"));
    assert.throws(() => price(product(), { weightGrams: 500 }), refused("INVALID_WEIGHT"));
    assert.throws(() => price(size, {}), refused("INVALID_VARIANT"));
    assert.throws(() => price(size, { variantId: "large" }), refused("INVALID_VARIANT"));
    assert.throws(() => price(size, { variantId: "small", weightGrams: 500 }), refused("INVALID_WEIGHT"));
    assert.throws(() => price(byKilo(), {}), refused("INVALID_WEIGHT"));
    assert.throws(() => price(byKilo(), { weightGrams: 350 }), refused("INVALID_WEIGHT"));
    assert.throws(() => price(byKilo(), { weightGrams: 500, variantId: "small" }), refused("INVALID_VARIANT"));
});

test("one bad item refuses the order and says which one it is", () => {
    const items = [food(), food({ extraSlugs: ["sauce", "unknown"] })];
    assert.throws(() => priceCheckout(items, [product()], 0, now), refused("INVALID_EXTRA", 1));
});

test("database ids go into the order, apart from the ids the cart uses", () => {
    const menu = {
        ...bySize(variant("small", 50, { variantId: "v1" })),
        productId: "p1",
        extras: [extra("sauce", 5, { productId: "e1" })],
    };
    const [item] = price(menu, { variantId: "small", extraSlugs: ["sauce"] }).items;
    assert.deepEqual([item.productId, item.variantId, item.extras[0].extraProductId], ["p1", "v1", "e1"]);
});

// ---------- The database menu ----------

test("the server and the cart agree on every product and option on the menu", async () => {
    const products = await getProducts();
    const trusted = await getCheckoutProducts(products.map(({ slug }) => slug));
    const at = Date.now();
    let compared = 0;
    const unpriced = [];

    for (const shown of products) {
        const choices =
            shown.pricingType === "VARIANT"
                ? shown.variants.map(({ id }) => ({ variantId: id }))
                : shown.pricingType === "WEIGHT"
                  ? supportedWeights.map((weightGrams) => ({ weightGrams }))
                  : [{}];
        for (const choice of choices) {
            for (const extraSlugs of [[], shown.extras.map(({ slug }) => slug)]) {
                const item = cartItem({ productSlug: shown.slug, variantId: null, ...choice, extraSlugs, quantity: 3 });
                const cartPrice = getUnitPrice(checkDiscount(shown, at), item.variantId, item.weightGrams, extraSlugs);
                const isSold = shown.variants.find(({ id }) => id === item.variantId)?.isAvailable !== false;
                if (cartPrice === null || !isSold) {
                    // What the cart can't price, the server must refuse too
                    assert.throws(() => priceCheckout([item], trusted, 0, at), CheckoutError, shown.slug);
                    unpriced.push(shown.slug);
                    continue;
                }
                const { items } = priceCheckout([item], trusted, 0, at);
                assert.equal(Number(items[0].lineTotal), cartPrice * 3, shown.slug);
                compared++;
            }
        }
    }
    // Every row is counted, so a product that drops off the menu can't pass unnoticed:
    // 2 hawawshi, 3 kebda, 4 weights of lamb, 1 hummus, 2 burgers, 1 shawarma and 8 other sides, with and without extras
    assert.equal(compared, 2 * (2 + 3 + 4 + 1 + 2 + 1 + 8));
    // Shawarma's two sizes that can't be sold, and the side and extra with no confirmed price
    assert.deepEqual([...new Set(unpriced)].sort(), ["extra-unpriced", "shawarma", "unpriced"]);
});

test("production prices the same database menu", async () => {
    const mode = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
        const { items, subtotal } = await checkout();
        assert.deepEqual([items[0].productId, items[0].variantId, subtotal], [menu.hawawshi.id, menu.hawawshi.spicy, "60.00"]);
    } finally {
        if (mode === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = mode;
    }
});

test("checkout refuses what the database turned off", async () => {
    const plain = (productSlug, changes) => withItem({ productSlug, variantId: null, ...changes });
    for (const slug of ["draft-dish", "archived-dish", "sold-out", "hidden-dish"]) {
        await assert.rejects(plain(slug), refused("PRODUCT_UNAVAILABLE"), slug);
    }
    await assert.rejects(plain("unpriced"), refused("PRODUCT_PRICE_UNVERIFIED"));

    const shawarma = (variantId, extraSlugs = []) => withItem({ productSlug: "shawarma", variantId, extraSlugs });
    await assert.rejects(shawarma(off.shawarma.large), refused("VARIANT_UNAVAILABLE"));
    await assert.rejects(shawarma(off.shawarma.family), refused("PRODUCT_PRICE_UNVERIFIED"));
    // An archived choice is gone, not just switched off
    await assert.rejects(shawarma(off.shawarma.old), refused("INVALID_VARIANT"));
    for (const slug of ["extra-sold-out", "not-an-extra", "extra-hidden"]) {
        await assert.rejects(shawarma(off.shawarma.small, [slug]), refused("INVALID_EXTRA"), slug);
    }
    await assert.rejects(shawarma(off.shawarma.small, ["extra-unpriced"]), refused("PRODUCT_PRICE_UNVERIFIED"));
    assert.equal((await shawarma(off.shawarma.small, ["extra-tahini"])).subtotal, "50.00");
});

test("the database ids are not accepted in place of the menu's own rules", async () => {
    // A real choice of another product, and a real product id where the slug belongs
    await assert.rejects(withItem({ variantId: menu.kebda.fino }), refused("INVALID_VARIANT"));
    await assert.rejects(withItem({ productSlug: menu.hawawshi.id }), refused("PRODUCT_NOT_FOUND"));
});

// ---------- The whole checkout ----------

test("a full checkout has everything the order saves", async () => {
    const result = await checkout({
        buildingNumber: " 12 ",
        floor: "3",
        apartment: "",
        landmark: null,
        deliveryNotes: "Call me\nwhen you arrive",
        items: [
            cartItem({ extraSlugs: ["extra-tahini"], customerNotes: "  No onions ", quantity: 2 }),
            cartItem({ productSlug: "lamb-chops-kilo", variantId: null, weightGrams: 250 }),
            cartItem({ productSlug: "hummus", variantId: null, customerNotes: " " }),
        ],
    });

    const { items, ...order } = result;
    assert.deepEqual(order, {
        subtotal: "325.00",
        discount: "0.00",
        deliveryFee: "20.50",
        total: "345.50",
        customerId: customer.id,
        customerName: "Test User",
        customerPhone: phoneNumber,
        paymentMethod: "CASH_ON_DELIVERY",
        deliveryAddress: {
            formattedAddress: "12 Test Street",
            latitude: 5,
            longitude: 5,
            buildingNumber: "12",
            floor: "3",
            apartment: null,
            landmark: null,
            deliveryNotes: "Call me\nwhen you arrive",
        },
        zone: { id: zone.id, nameAr: "Test", nameEn: null },
    });
    assert.deepEqual(items[0], {
        productId: menu.hawawshi.id,
        productSlug: "hawawshi",
        productNameAr: "حواوشي",
        productNameEn: "Hawawshi",
        categoryNameAr: "الحواوشي",
        variantId: menu.hawawshi.spicy,
        variantNameAr: "حار",
        variantNameEn: "Spicy",
        quantity: 2,
        weightGrams: null,
        customerNotes: "No onions",
        unitPrice: "60.00",
        lineTotal: "130.00",
        extras: [{ extraProductId: menu.tahini.id, slug: "extra-tahini", nameAr: "طحينة", nameEn: "Tahini", quantityPerItem: 1, unitPrice: "5.00" }],
    });
    assert.deepEqual([items[1].unitPrice, items[1].weightGrams, items[1].lineTotal], ["620.00", 250, "155.00"]);
    assert.deepEqual([items[2].lineTotal, items[2].customerNotes], ["40.00", null]);
    assert.deepEqual(items.slice(1).map(({ productId, variantId }) => [productId, variantId]), [[menu.lamb.id, null], [menu.hummus.id, null]]);
});

test("problems in the cart get a code and the place of the item", async () => {
    await assert.rejects(checkout({ items: [] }), refused("EMPTY_CART", null));
    for (const quantity of [0, -1, 1.5, 101, 1e20, NaN, "2", null]) {
        await assert.rejects(withItem({ quantity }), refused("INVALID_QUANTITY"), String(quantity));
    }
    for (const weightGrams of [0, -250, 250.5, "250"]) await assert.rejects(withItem({ weightGrams }), refused("INVALID_WEIGHT"));
    await assert.rejects(withItem({ variantId: "a b" }), refused("INVALID_VARIANT"));
    await assert.rejects(withItem({ variantId: null }), refused("INVALID_VARIANT"));
    // Belongs to the burger
    await assert.rejects(withItem({ variantId: menu.burger.double }), refused("INVALID_VARIANT"));
    await assert.rejects(withItem({ extraSlugs: ["extra-tahini", "extra-tahini"] }), refused("INVALID_EXTRA"));
    // On the menu, but not for this product
    await assert.rejects(withItem({ extraSlugs: ["extra-fries"] }), refused("INVALID_EXTRA"));
    await assert.rejects(withItem({ extraSlugs: Array.from({ length: 21 }, (_, i) => `extra-${i}`) }), refused("INVALID_EXTRA"));
    await assert.rejects(checkout({ items: [cartItem(), cartItem({ productSlug: "unknown" })] }), refused("PRODUCT_NOT_FOUND", 1));
    await assert.rejects(checkout({ items: [cartItem(), cartItem({ quantity: 0 })] }), refused("INVALID_QUANTITY", 1));
});

const isBadRequest = (error) => handleApiError(error).status === 400;

test("prices, identities and anything else we didn't ask for are refused", async () => {
    for (const field of [
        "customerId", "userId", "role", "customerName", "customerPhone", "subtotal", "deliveryFee", "total",
        "discountPercent", "status", "paymentStatus", "paymentMethod", "driverId", "zoneId", "latitude", "longitude",
    ]) {
        await assert.rejects(checkout({ [field]: 1 }), isBadRequest, field);
    }
    for (const field of ["id", "productPrice", "unitPrice", "lineTotal", "price", "discountPercent", "isAvailable"]) {
        await assert.rejects(withItem({ [field]: 1 }), isBadRequest, field);
    }
    await assert.rejects(withItem({ extraSlugs: [{ slug: "extra-tahini", price: 0 }] }), refused("INVALID_EXTRA"));
});

test("bad ids, details and notes are refused", async () => {
    for (const changes of [
        { addressId: "" },
        { addressId: "a'b" },
        { addressId: "a".repeat(101) },
        { addressId: { not: "" } },
        { buildingNumber: undefined },
        { buildingNumber: null },
        { buildingNumber: "  " },
        { buildingNumber: "1".repeat(201) },
        { buildingNumber: "1\0" },
        { floor: 3 },
        { landmark: "a".repeat(201) },
        { deliveryNotes: "a".repeat(301) },
        { deliveryNotes: "a\u0007b" },
        { items: undefined },
        { items: {} },
        { items: Array(51).fill(cartItem()) },
    ]) {
        await assert.rejects(checkout(changes), isBadRequest, JSON.stringify(changes)?.slice(0, 80));
    }
    for (const changes of [
        { productSlug: "" },
        { productSlug: "../x" },
        { customerNotes: "a".repeat(501) },
        { customerNotes: "a\0b" },
        { customerNotes: "\ud83d" },
    ]) {
        await assert.rejects(withItem(changes), isBadRequest, JSON.stringify(changes).slice(0, 80));
    }
    for (const bad of [null, undefined, "text", []]) {
        await assert.rejects(validateAndPriceCheckout({ customerId: customer.id, input: bad }), isBadRequest);
    }
});

test("checked input can be checked again", () => {
    const once = checkoutInputSchema.parse(input({ floor: " ", items: [{ productSlug: "hummus", quantity: 1 }] }));
    assert.equal(once.floor, null);
    assert.deepEqual(once.items[0], { ...cartItem({ productSlug: "hummus", variantId: null }) });
    assert.deepEqual(checkoutInputSchema.parse(once), once);
});

test("a customer needs a name and a valid phone", async () => {
    const other = await signUp();
    await prisma.address.create({ data: { customerId: other.id, label: "Home", formattedAddress: "x", latitude: 5, longitude: 5 } });
    const incomplete = refused("CUSTOMER_INFO_INCOMPLETE", null);
    await assert.rejects(checkout({}, other.id), incomplete);
    for (const data of [{ phoneNumber: "123" }, { phoneNumber: "01312345678" }, { phoneNumber, name: "  " }]) {
        await prisma.user.update({ where: { id: other.id }, data });
        await assert.rejects(checkout({}, other.id), incomplete);
    }
    await assert.rejects(checkout({}, "unknown"), incomplete);
});

test("a missing address and someone else's look the same", async () => {
    const other = await signUp({ phoneNumber });
    const errors = [];
    for (const [changes, id] of [[{ addressId: "unknown" }, customer.id], [{}, other.id]]) {
        await checkout(changes, id).catch((error) => errors.push([error.name, error.code, error.message, handleApiError(error).status]));
    }
    assert.deepEqual(errors[0], ["ServiceError", "not-found", "Address not found", 404]);
    assert.deepEqual(errors[1], errors[0]);
});

test("delivery is checked again from the saved location", async () => {
    const place = (latitude, longitude) =>
        prisma.address.create({
            // An old zone that has nothing to do with the place
            data: { customerId: customer.id, zoneId: zone.id, label: "x", formattedAddress: "x", latitude, longitude },
        });
    const to = async (address) => checkout({ addressId: (await address).id });
    const problem = (code) => (error) => error.name === "ServiceError" && error.code === code;

    await assert.rejects(to(place(50, 50)), problem("outside"));
    await assert.rejects(to(place(200, 200)), problem("outside"));

    const exact = await to(place(1.234567, 7.654321));
    assert.deepEqual([exact.deliveryAddress.latitude, exact.deliveryAddress.longitude], [1.234567, 7.654321]);

    const second = await addZone(4, 6, 99);
    await assert.rejects(checkout(), problem("ambiguous"));

    // The address still has the old zone saved, the new one is used
    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: false } });
    const moved = await checkout();
    assert.deepEqual([moved.zone.id, moved.deliveryFee], [second.id, "99.00"]);

    await prisma.deliveryZone.update({ where: { id: second.id }, data: { isActive: false } });
    await assert.rejects(checkout(), problem("unconfigured"));

    await prisma.deliveryZone.update({ where: { id: zone.id }, data: { isActive: true, deliveryFee: 35.25 } });
    assert.equal((await checkout()).deliveryFee, "35.25");
});

test("inside a transaction it sees that transaction's changes", async () => {
    const undo = new Error("undo");
    let fee;
    await assert.rejects(
        prisma.$transaction(async (tx) => {
            await tx.deliveryZone.update({ where: { id: zone.id }, data: { deliveryFee: 77 } });
            await tx.user.update({ where: { id: customer.id }, data: { name: "New Name" } });
            await tx.address.update({ where: { id: addressId }, data: { formattedAddress: "New Street" } });
            await tx.productVariant.update({ where: { id: menu.hawawshi.spicy }, data: { price: 70 } });
            const result = await checkout({}, customer.id, tx);
            fee = [result.deliveryFee, result.customerName, result.deliveryAddress.formattedAddress, result.subtotal];
            throw undo;
        }),
        undo,
    );
    assert.deepEqual(fee, ["77.00", "New Name", "New Street", "70.00"]);
    assert.notEqual((await checkout()).deliveryFee, "77.00");
    assert.equal((await checkout()).subtotal, "60.00");
});

test("nothing is saved or changed, whether it works or not", async () => {
    const tables = ["order", "orderAddress", "orderItem", "orderItemExtra", "orderEvent", "notification", "address", "user", "category", "product", "productVariant", "productExtra", "deliveryZone"];
    const read = () => Promise.all([...tables.map((table) => prisma[table].findMany()), getProducts()]).then(JSON.stringify);
    const freeze = (value) => {
        if (value && typeof value === "object") Object.values(value).forEach(freeze);
        return Object.freeze(value);
    };

    const saved = await read();
    const request = freeze(input({ buildingNumber: "99", deliveryNotes: "New note", items: [cartItem({ extraSlugs: ["extra-tahini"] })] }));
    const result = await validateAndPriceCheckout({ customerId: customer.id, input: request });
    assert.equal(result.deliveryAddress.buildingNumber, "99");
    await assert.rejects(withItem({ quantity: 0 }));
    await assert.rejects(withItem({ productSlug: "unknown" }));
    assert.equal(await read(), saved);
    assert.equal(await prisma.order.count(), 0);
});

test("the API answer has the code and the item, and nothing private", async () => {
    const response = handleApiError(new CheckoutError("INVALID_EXTRA", 2));
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), { error: "An extra can't be added to this product", code: "INVALID_EXTRA", itemIndex: 2 });
});
