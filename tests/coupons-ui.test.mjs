// Coupons on the screen: the checkout card, the summary, asking the server, and the staff form
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const checkout = "app/[locale]/(customer)/checkout";
const coupons = "app/[locale]/(admin)/admin/coupons";
const { CouponCard } = await load(`${checkout}/_components/coupon-card.tsx`);
const { OrderSummary } = await load(`${checkout}/_components/order-summary.tsx`);
const { CheckoutForm } = await load(`${checkout}/_components/checkout-form.tsx`);
const { useCoupon } = await load(`${checkout}/_hooks/use-coupon.ts`);
const { getQuoteKey } = await load(`${checkout}/_hooks/use-delivery-quote.ts`);
const { getProblem, PlaceOrderError } = await load(`${checkout}/_utils/place-order.utils.ts`);
const { CouponForm } = await load(`${coupons}/_components/coupon-form.tsx`);
const { buildCouponFormSchema, getCouponFormValues, toCouponData } = await load(`${coupons}/_utils/coupon-form.utils.ts`);
const { DayCalendar } = await load("app/[locale]/(admin)/_components/day-calendar.tsx");

const realFetch = globalThis.fetch;
let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    requests = [];
    // No test may reach a real server
    globalThis.fetch = async (url, { body, signal }) => {
        requests.push({ url, body: JSON.parse(body) });
        signal.throwIfAborted();
        return answer(requests.at(-1));
    };
});
afterEach(() => client.clear());
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (locale, element) =>
    renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC", onError: (error) => { throw error; } },
            h(QueryClientProvider, { client }, element)),
    );
const getText = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

const lines = [{ id: "1", name: "Hawawshi", quantity: 2, total: 120 }];
const coupon = (changes) => ({ code: "SAVE10", discount: "12.00", isLoading: false, error: null, apply() {}, remove() {}, onRetry() {}, ...changes });

// ---------- Checkout ----------

test("the summary takes the coupon off, with and without a delivery fee", () => {
    const quote = { addressId: "a1", addressVersion: "2026-01-01T00:00:00.000Z", pricingSource: "ZONE", distanceMeters: null, deliveryFee: "25.00" };
    const delivery = { isLoading: false, needsAddress: false, error: null, canRecover: false, onRetry() {} };
    const show = (props) => getText(render("en", h(OrderSummary, { lines, delivery, ...props })));
    const withFee = show({ discount: "12.00", delivery: { ...delivery, quote } });
    for (const words of ["Subtotal EGP 120", "Coupon discount -EGP 12", "EGP 25", "Total EGP 133"]) assert.ok(withFee.includes(words), words);
    assert.ok(show({ discount: "12.00" }).includes("Total before delivery EGP 108"));
    assert.ok(!show({}).includes("Coupon discount"));
});

test("the card shows the code, its discount or what is wrong, in both languages", () => {
    for (const locale of ["ar", "en"]) {
        const t = messages(locale).CheckoutPage;
        const show = (changes) => getText(render(locale, h(CouponCard, { coupon: coupon(changes), isDisabled: false })));
        assert.ok(show({ code: undefined, discount: undefined }).includes(t.coupon.apply));
        assert.ok(show().includes("SAVE10") && show().includes(t.coupon.remove));
        assert.ok(show({ discount: undefined, isLoading: true }).includes(t.coupon.checking));
        for (const [problem, canRetry] of [["COUPON_NOT_AVAILABLE", false], ["COUPON_RATE_LIMITED", false], ["couponFailed", true]]) {
            const html = render(locale, h(CouponCard, {
                coupon: coupon({ discount: undefined, error: new PlaceOrderError(problem) }), isDisabled: false,
            }));
            const text = getText(html);
            assert.ok(text.includes(t.placeError.messages[problem]), problem);
            const retry = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
                .filter(([, , content]) => getText(content) === messages(locale).ErrorPage.retry);
            assert.equal(retry.length, canRetry ? 1 : 0, problem);
            if (canRetry) assert.doesNotMatch(retry[0][1], /\s(?:disabled(?:=|\s|$)|aria-disabled="true")/);
        }
    }
});

test("the order waits for the discount, and a guest has no coupon field", () => {
    const address = { id: "a1", label: "Home", formattedAddress: "12 Test Street", buildingNumber: "12", deliveryFee: 25, version: "2026-01-01T00:00:00.000Z" };
    client.setQueryData([...getQuoteKey("u1"), address.id, address.version, address.deliveryFee], {
        addressId: "a1", addressVersion: address.version, pricingSource: "ZONE", distanceMeters: null, deliveryFee: "25.00",
    });
    const form = (props) =>
        render("en", h(CheckoutForm, {
            userId: "u1", lines, addresses: [address], onSubmit() {}, onAddressChange() {}, isPending: false, isBlocked: false, ...props,
        }));
    const isDisabled = (html) => /\sdisabled=""/.test(html.match(/<button[^>]*type="submit".*?<\/button>/)[0]);
    assert.equal(isDisabled(form({ coupon: coupon() })), false);
    assert.equal(isDisabled(form({ coupon: coupon({ code: undefined, discount: undefined }) })), false);
    assert.equal(isDisabled(form({ coupon: coupon({ discount: undefined }) })), true);
    // It may already be saved, so the customer can still find out
    assert.equal(isDisabled(form({ coupon: coupon({ discount: undefined }), canRecover: true })), false);
    assert.ok(form({ coupon: coupon({ code: undefined, discount: undefined }) }).includes('id="couponCode"'));
    assert.ok(!form({}).includes('id="couponCode"'));
});

// The smallest page React can render into
async function openCoupon(t) {
    globalThis.window = globalThis;
    globalThis.HTMLIFrameElement = class {};
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    let result;
    function Probe({ userId, items, subtotal, canAsk }) {
        result = useCoupon(userId, items, subtotal, canAsk);
        return null;
    }
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    const root = createRoot(Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } }));
    t.after(async () => {
        await act(async () => root.unmount());
        for (const name of ["window", "HTMLIFrameElement", "IS_REACT_ACT_ENVIRONMENT"]) delete globalThis[name];
    });
    return {
        coupon: () => result,
        apply: (code) => act(async () => result.apply(code)),
        async until(check) {
            for (let attempt = 0; attempt < 100 && !check(); attempt++) {
                await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
            }
            assert.ok(check(), "it never happened");
        },
        show: (props) =>
            act(async () => root.render(h(QueryClientProvider, { client }, h(Probe, { userId: "u1", items: [cartLine], subtotal: "60.00", canAsk: true, ...props })))),
    };
}
const cartLine = { id: "l1", productSlug: "hawawshi", variantId: "v1", weightGrams: null, extraSlugs: [], customerNotes: " ", quantity: 1, price: 1 };
const found = (discount) => () => Response.json({ success: true, data: { couponCode: "SAVE10", subtotal: "60.00", discount } });

test("a new price or cart asks again, and the old discount is gone at once", async (t) => {
    answer = found("6.00");
    const hook = await openCoupon(t);
    await hook.show();
    assert.equal(requests.length, 0);
    await hook.apply(" save10 ");
    await hook.until(() => hook.coupon().discount);
    assert.deepEqual([hook.coupon().code, hook.coupon().discount], ["SAVE10", "6.00"]);
    const item = { ...cartLine };
    delete item.price;
    delete item.id;
    assert.deepEqual(requests, [{ url: "/api/checkout/coupon", body: { couponCode: "SAVE10", items: [{ ...item, customerNotes: null }] } }]);

    let release;
    answer = () => new Promise((resolve) => (release = () => resolve(found("7.00")())));
    await hook.show({ subtotal: "70.00" });
    await hook.until(() => release);
    assert.deepEqual([hook.coupon().discount, hook.coupon().isLoading], [undefined, true]);
    await act(async () => release());
    await hook.until(() => hook.coupon().discount === "7.00");
});

test("a refused code isn't asked about again on its own", async (t) => {
    answer = () => Response.json({ error: "private server text", code: "COUPON_NOT_AVAILABLE" }, { status: 422 });
    const hook = await openCoupon(t);
    await hook.show();
    await hook.apply("WRONG");
    await hook.until(() => hook.coupon().error);
    assert.deepEqual([getProblem(hook.coupon().error), hook.coupon().discount, requests.length], ["COUPON_NOT_AVAILABLE", undefined, 1]);

    answer = () => new Response("<html>", { status: 502 });
    await hook.apply("OTHER");
    await hook.until(() => hook.coupon().error && getProblem(hook.coupon().error) === "couponFailed");
    assert.equal(requests.length, 2);
});

test("the code stays with its account, and nothing is asked while the cart can't be ordered", async (t) => {
    answer = found("6.00");
    const hook = await openCoupon(t);
    await hook.show({ canAsk: false });
    await hook.apply("SAVE10");
    assert.deepEqual([requests.length, hook.coupon().discount], [0, undefined]);
    await hook.show({ userId: "u2" });
    assert.deepEqual([requests.length, hook.coupon().code], [0, undefined]);
});

// ---------- The staff form ----------

const today = "2027-01-01";
const saved = {
    id: "c1", code: "SAVE10", type: "FIXED", value: 50, maxDiscount: null, minimumOrder: 200, startsOn: "2027-01-01", endsOn: "2027-01-31",
    maxUses: null, maxUsesPerCustomer: 1, isActive: true, state: "ACTIVE", uses: 3, version: "2027-01-01T00:00:00.000Z",
};
const problems = (values) => (buildCouponFormSchema((field) => field).safeParse(values).error?.issues ?? []).map(({ message }) => message);

test("a new coupon starts today and needs a code, a value and a last day", () => {
    const values = getCouponFormValues(today);
    assert.deepEqual([values.type, values.startsOn, values.endsOn], ["PERCENT", today, ""]);
    assert.deepEqual(problems(values).sort(), ["code", "endsOn", "value"]);
    const filled = { ...values, code: "save١٠", value: "١٠", endsOn: "2027-01-31" };
    assert.deepEqual(problems(filled), []);
    assert.equal(toCouponData(filled).value, 10);
    for (const [field, text] of [["value", "101"], ["value", "10.5"], ["maxDiscount", "0"], ["maxUses", "abc"], ["endsOn", "2026-12-31"], ["code", "a b"]]) {
        assert.deepEqual(problems({ ...filled, [field]: text }), [field], text);
    }
});

test("a fixed amount drops the maximum typed before", () => {
    const values = { ...getCouponFormValues(today, saved), maxDiscount: "5" };
    assert.equal(toCouponData(values).maxDiscount, null);
    assert.deepEqual(problems(values), []);
});

test("the last day's calendar opens before a day is chosen", () => {
    const { endsOn: value, startsOn: min } = getCouponFormValues(today);
    for (const [first, month] of [[min, "January 2027"], ["2027-03-10", "March 2027"]]) {
        const html = render("en", h(DayCalendar, { value, today, min: first, onChange() {} }));
        assert.ok(getText(html).includes(month), month);
        assert.ok(!html.includes('aria-selected="true"'));
    }
});

test("the code can only be typed for a new coupon, in both languages", () => {
    for (const locale of ["ar", "en"]) {
        const t = messages(locale).Admin.Coupons;
        const form = (opened) => render(locale, h(CouponForm, { today, opened, isSaving: false, error: null, onSave() {}, onCancel() {} }));
        assert.ok(form().includes('name="code"') && form().includes('name="maxDiscount"') && form().includes(t.percent));
        const edit = form(saved);
        assert.ok(!edit.includes('name="code"') && !edit.includes('name="maxDiscount"'));
        assert.ok(getText(edit).includes(t.amount) && getText(edit).includes(t.editNote));
    }
});

test("both languages have the same words", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    const [ar, en] = ["ar", "en"].map(messages);
    assert.deepEqual(getKeys(ar.Admin.Coupons), getKeys(en.Admin.Coupons));
    assert.deepEqual(getKeys(ar.CheckoutPage), getKeys(en.CheckoutPage));
});
