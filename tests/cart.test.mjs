import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";

const cart = await load("app/[locale]/(customer)/cart/_utils/cart.utils.ts");
const { checkDiscount } = await load("app/[locale]/(customer)/products/_utils/product.utils.ts");

after(() => stop({ $disconnect() {} }));

const tahini = { slug: "extra-tahini", nameAr: "طحينة", nameEn: "Tahini", price: 5 };
const kebda = {
    slug: "kebda",
    pricingType: "VARIANT",
    basePrice: null,
    priceVerified: true,
    discountPercent: null,
    discountStartsAt: null,
    discountEndsAt: null,
    variants: [
        { id: "fino", price: 55, priceVerified: true, isAvailable: true },
        { id: "kaiser", price: null, priceVerified: false, isAvailable: true },
    ],
    extras: [tahini],
};
const byKilo = { ...kebda, slug: "kofta", pricingType: "WEIGHT", basePrice: 400, variants: [] };

const item = (changes) => ({
    productSlug: "kebda",
    variantId: "fino",
    weightGrams: null,
    extraSlugs: [],
    customerNotes: "",
    quantity: 1,
    ...changes,
});

test("an extra is added on top without the discount", () => {
    const product = { ...kebda, discountPercent: 20 };
    assert.equal(cart.getUnitPrice(product, "fino", null, ["extra-tahini"]), 44 + 5);
});

test("the weight changes the price of the food only", () => {
    assert.equal(cart.getUnitPrice(byKilo, null, 250, ["extra-tahini"]), 100 + 5);
    assert.equal(cart.getUnitPrice(byKilo, null, 1500, []), 600);
});

test("a missing price is never zero", () => {
    assert.equal(cart.getUnitPrice(kebda, "kaiser", null, []), null);
    assert.equal(cart.getUnitPrice(kebda, null, null, []), null);
});

test("a finished discount goes back to the full price", () => {
    const product = { ...kebda, discountPercent: 20, discountEndsAt: new Date(1000) };
    assert.equal(cart.getUnitPrice(checkDiscount(product, 999), "fino", null, []), 44);
    assert.equal(cart.getUnitPrice(checkDiscount(product, 1000), "fino", null, []), 55);
});

test("the same choices are merged, different notes are not", () => {
    let items = cart.addToCart([], item({ quantity: 2 }));
    items = cart.addToCart(items, item({ customerNotes: "  " }));
    items = cart.addToCart(items, item({ customerNotes: "من غير شطة" }));
    assert.deepEqual(items.map(({ quantity }) => quantity), [3, 1]);
});

test("an edit replaces its own item, or joins the same one", () => {
    let items = cart.addToCart([], item());
    items = cart.addToCart(items, item({ extraSlugs: ["extra-tahini"] }));

    const replaced = cart.addToCart(items, item({ quantity: 4 }), items[0].id);
    assert.deepEqual(replaced.map(({ quantity }) => quantity), [4, 1]);

    const merged = cart.addToCart(items, item(), items[1].id);
    assert.deepEqual(merged.map(({ quantity }) => quantity), [2]);
});

test("an old edit link never opens another item", () => {
    let items = cart.addToCart([], item());
    items = cart.addToCart(items, item({ extraSlugs: ["extra-tahini"] }));
    const [first, second] = items;
    const link = cart.getItemKey(first);

    assert.equal(cart.findEditedItem(items, "kebda", link), first);
    assert.equal(cart.findEditedItem(items, "kofta", link), undefined);
    // The old links had the place in the cart, and an empty one was read as the first item
    for (const old of [null, "", "0", "1"]) assert.equal(cart.findEditedItem(items, "kebda", old), undefined);

    // The second item takes the first place, but the link still means the first one
    items = cart.removeFromCart(items, first.id);
    assert.equal(cart.findEditedItem(items, "kebda", link), undefined);
    assert.equal(cart.findEditedItem(items, "kebda", cart.getItemKey(second)), second);

    // A new quantity doesn't change the link
    assert.equal(cart.getItemKey({ ...second, quantity: 9 }), cart.getItemKey(second));
});
