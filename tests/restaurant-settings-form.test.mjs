// The settings page in the browser: what gets sent, saving, the location and what is shown.
// There is no DOM here, so clicks and typing inside the form are not covered
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { FormProvider, useForm } from "react-hook-form";
import { load, stop } from "./setup.mjs";

// A made up key, set before the geocoding code reads it. No request leaves the test
const hadMapKey = Object.hasOwn(process.env, "NEXT_PUBLIC_MAPTILER_API_KEY");
const savedMapKey = process.env.NEXT_PUBLIC_MAPTILER_API_KEY;
process.env.NEXT_PUBLIC_MAPTILER_API_KEY = "fake-map-key";

const feature = "features/admin-settings";
const page = "app/[locale]/(admin)/admin/settings";
const { getSettingsChanges, isDistancePricingConfigured, toFormValues } = await load(`${feature}/_utils/admin-settings-form.utils.ts`);
const { buildSettingsFormSchema, updateSettingsSchema } = await load(`${feature}/_schemas/admin-settings.schema.ts`);
const { updateSettingsOptions } = await load(`${feature}/_hooks/use-update-settings.ts`);
const { adminSettingsKeys } = await load(`${feature}/_utils/admin-settings-query.utils.ts`);
const { fetchAdminSettings, SettingsRequestError } = await load(`${feature}/_services/admin-settings-client.service.ts`);
const { SettingsForm } = await load(`${page}/_components/settings-form.tsx`);
const { OperationsCard } = await load(`${page}/_components/operations-card.tsx`);
const { useRestaurantLocation } = await load(`${page}/_hooks/use-restaurant-location.ts`);
const { getView } = await load(`${page}/_utils/location-view.utils.ts`);
const { DEFAULT_CENTER, formatCoordinates } = await load("shared/_utils/coordinates.utils.ts");

const realFetch = globalThis.fetch;
const version = "2026-01-01T00:00:00.000Z";
const unconfigured = { isConfigured: false, version: null };
const configured = {
    isConfigured: true,
    nameAr: "البيضا",
    nameEn: "El Beida",
    phoneNumber: "034801234",
    contactEmail: "owner@example.com",
    addressAr: "عنوان المطعم",
    addressEn: "Restaurant street",
    currency: "AED",
    timezone: "Asia/Dubai",
    automaticHours: false, isOpen: true,
    openingTime: "10:00",
    closingTime: "02:00",
    minimumOrderAmount: "50.00",
    latitude: 31.2,
    longitude: 29.9,
    formattedAddress: "Saved map address",
    pricePerKm: "5.00",
    minimumDeliveryFee: "30.00",
    notifyNewOrders: true,
    notifyDeliveryOutcome: true,
    version,
};
const changesFrom = (values, opened = configured) => getSettingsChanges({ ...toFormValues(opened), ...values }, opened);

// Each problem says which message was picked for which box
const messages = Object.fromEntries(
    ["required", "name", "email", "phone", "address", "time", "amount", "timesPair", "timesEqual", "location"].map((key) => [key, key]),
);
function problems(values, opened = configured) {
    const result = buildSettingsFormSchema(opened, messages).safeParse({ ...toFormValues(opened), ...values });
    return Object.fromEntries((result.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]));
}

let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
    requests = [];
    answer = () => Response.json({}, { status: 500 });
    globalThis.fetch = async (url, request = {}) => {
        requests.push({ url: String(url), ...request });
        return answer(String(url), request);
    };
});
afterEach(() => {
    client.clear();
    delete navigator.geolocation;
});
after(async () => {
    globalThis.fetch = realFetch;
    if (hadMapKey) process.env.NEXT_PUBLIC_MAPTILER_API_KEY = savedMapKey;
    else delete process.env.NEXT_PUBLIC_MAPTILER_API_KEY;
    await stop({ $disconnect() {} });
});

test("the form opens with what is saved, or with the database's defaults", () => {
    const values = toFormValues(configured);
    assert.equal(values.nameAr, "البيضا");
    assert.equal(values.minimumOrderAmount, "50.00");
    assert.deepEqual([values.latitude, values.longitude, values.formattedAddress], [31.2, 29.9, "Saved map address"]);
    assert.equal("currency" in values, false);
    assert.equal("timezone" in values, false);

    assert.deepEqual(toFormValues(unconfigured), {
        nameAr: "", nameEn: "", contactEmail: "", phoneNumber: "", addressAr: "", addressEn: "",
        automaticHours: false, isOpen: true, openingTime: "", closingTime: "", minimumOrderAmount: "0.00",
        pricePerKm: "", minimumDeliveryFee: "", notifyNewOrders: true, notifyDeliveryOutcome: true,
        latitude: null, longitude: null, formattedAddress: "",
    });
});

test("nothing is sent for an untouched form, also with spaces around a value", () => {
    assert.deepEqual(changesFrom({}), {});
    assert.deepEqual(changesFrom({ nameAr: "  البيضا  ", minimumOrderAmount: "50.00 " }), {});
    assert.deepEqual(changesFrom({}, unconfigured), {});
});

test("only what was changed is sent, and an emptied box clears the value", () => {
    assert.deepEqual(changesFrom({ nameEn: "Abu Shahd" }), { nameEn: "Abu Shahd" });
    assert.deepEqual(changesFrom({ isOpen: false }), { isOpen: false });
    assert.deepEqual(changesFrom({ notifyNewOrders: false }), { notifyNewOrders: false });
    assert.deepEqual(changesFrom({ notifyDeliveryOutcome: false }), { notifyDeliveryOutcome: false });
    assert.deepEqual(changesFrom({ minimumOrderAmount: "0", pricePerKm: "0" }), { minimumOrderAmount: "0", pricePerKm: "0" });
    for (const name of ["nameEn", "contactEmail", "phoneNumber", "addressAr", "addressEn", "openingTime", "closingTime", "pricePerKm", "minimumDeliveryFee"]) {
        assert.deepEqual(changesFrom({ [name]: "  " }), { [name]: null }, name);
    }
    // These two can't be cleared, so the box is checked instead
    assert.deepEqual(changesFrom({ nameAr: "", minimumOrderAmount: "" }), { nameAr: "", minimumOrderAmount: "" });
});

test("both coordinates go together, with the address of the new place", () => {
    assert.deepEqual(changesFrom({ latitude: 31.3 }), { latitude: 31.3, longitude: 29.9, formattedAddress: "Saved map address" });
    assert.deepEqual(changesFrom({ longitude: 30, formattedAddress: " " }), { latitude: 31.2, longitude: 30, formattedAddress: null });
    assert.deepEqual(changesFrom({ latitude: null, longitude: null, formattedAddress: "" }), {
        latitude: null, longitude: null, formattedAddress: null,
    });
    // Zero is a place too
    assert.deepEqual(changesFrom({ latitude: 0, longitude: 0, formattedAddress: "" }, unconfigured), {
        latitude: 0, longitude: 0, formattedAddress: null,
    });
    // The map text is only saved with a new place
    assert.deepEqual(changesFrom({ formattedAddress: "Other words" }), {});
});

test("what the form sends is something the API takes", () => {
    const changes = changesFrom({
        phoneNumber: "٠٣ ٤٨٠-١٢٣٤",
        contactEmail: "",
        minimumOrderAmount: "٧٥٫٥",
        openingTime: "",
        closingTime: "",
        latitude: null,
        longitude: null,
        formattedAddress: "",
    });
    const result = updateSettingsSchema.safeParse({ ...changes, expectedVersion: version });
    assert.equal(result.success, true, JSON.stringify(result.error?.issues));
});

test("the form names the box that is wrong", () => {
    assert.deepEqual(problems({ nameAr: "" }), { nameAr: "required" });
    assert.deepEqual(problems({ nameAr: "x".repeat(101) }), { nameAr: "name" });
    assert.deepEqual(problems({ minimumOrderAmount: "" }), { minimumOrderAmount: "required" });
    assert.deepEqual(problems({ minimumOrderAmount: "1.234" }), { minimumOrderAmount: "amount" });
    assert.deepEqual(problems({ pricePerKm: "-1", minimumDeliveryFee: "free" }), { pricePerKm: "amount", minimumDeliveryFee: "amount" });
    assert.deepEqual(problems({ contactEmail: "owner@" }), { contactEmail: "email" });
    assert.deepEqual(problems({ phoneNumber: "12" }), { phoneNumber: "phone" });
    assert.deepEqual(problems({ minimumOrderAmount: "٠", pricePerKm: "٢٫٥", minimumDeliveryFee: "" }), {});
});

test("the form checks the two times together", () => {
    const empty = { ...configured, openingTime: null, closingTime: null };
    assert.deepEqual(problems({ openingTime: "09:00" }, empty), { closingTime: "timesPair" });
    assert.deepEqual(problems({ closingTime: "23:00" }, empty), { openingTime: "timesPair" });
    assert.deepEqual(problems({ closingTime: "10:00" }), { closingTime: "timesEqual" });
    assert.deepEqual(problems({ openingTime: "" }), { openingTime: "timesPair" });
    assert.deepEqual(problems({ openingTime: "20:00", closingTime: "03:00" }), {});
    assert.deepEqual(problems({ openingTime: "", closingTime: "" }), {});
});

test("an odd saved value doesn't block saving something else, and a first save needs the name", () => {
    const odd = { ...configured, phoneNumber: "call us", pricePerKm: "1.234" };
    assert.deepEqual(problems({ nameEn: "New" }, odd), {});
    assert.deepEqual(problems({}, unconfigured), { nameAr: "required" });
    assert.deepEqual(problems({ nameAr: "البيضا" }, unconfigured), {});
});

const save = (variables) => new MutationObserver(client, updateSettingsOptions(client, "a")).mutate(variables);
const detail = adminSettingsKeys.detail("a");
const openedCopy = () => client.setQueryData(detail, { success: true, data: configured });
const isOld = () => client.getQueryState(detail).isInvalidated;

test("a save sends the version the form was opened with, and shows the saved copy", async () => {
    openedCopy();
    const newer = { ...configured, nameEn: "New", version: "2026-02-01T00:00:00.000Z" };
    answer = () => Response.json({ success: true, data: newer });

    await save({ nameEn: "New", expectedVersion: version });

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "/api/admin/settings");
    assert.equal(requests[0].method, "PATCH");
    assert.deepEqual(JSON.parse(requests[0].body), { nameEn: "New", expectedVersion: version });
    assert.deepEqual(client.getQueryData(detail), { success: true, data: newer });
    assert.equal(isOld(), false);
});

test("a failed save keeps what was loaded, and asks again only when it may be out of date", async () => {
    for (const [response, expected, isRefetched] of [
        [() => Response.json({ code: "SETTINGS_CHANGED" }, { status: 409 }), { cause: 409, code: "SETTINGS_CHANGED", fields: [] }, true],
        [() => Response.json({ fields: { phoneNumber: ["x"] } }, { status: 400 }), { cause: 400, code: undefined, fields: ["phoneNumber"] }, false],
        [() => new Response("<html>", { status: 500 }), { cause: 500, code: undefined, fields: [] }, true],
    ]) {
        openedCopy();
        answer = response;
        await assert.rejects(save({ isOpen: false, expectedVersion: version }), (error) => {
            assert.ok(error instanceof SettingsRequestError);
            assert.deepEqual({ cause: error.cause, code: error.code, fields: error.fields }, expected);
            return true;
        });
        assert.deepEqual(client.getQueryData(detail).data, configured);
        assert.equal(isOld(), isRefetched, String(expected.cause));
    }
    // One try each, only a person may send it again
    assert.equal(requests.length, 3);
});

test("a save with no answer is not repeated, and the settings are loaded again", async () => {
    openedCopy();
    answer = () => {
        throw new TypeError("Failed to fetch");
    };
    await assert.rejects(save({ isOpen: false, expectedVersion: version }), TypeError);
    assert.equal(requests.length, 1);
    assert.equal(isOld(), true);
});

test("losing access takes the settings off the screen", async () => {
    for (const status of [401, 403]) {
        openedCopy();
        answer = () => Response.json({}, { status });
        await assert.rejects(save({ isOpen: false, expectedVersion: version }));
        assert.equal(client.getQueryData(detail), undefined, String(status));
        client.removeQueries();
    }
    answer = () => Response.json({}, { status: 403 });
    await assert.rejects(fetchAdminSettings(), { cause: 403 });
});

const catalog = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const getText = (html) =>
    html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const getButton = (html, text) => (html.match(/<button[\s\S]*?<\/button>/g) ?? []).find((button) => getText(button).includes(text));

function renderForm(locale, latest) {
    return renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: catalog(locale), timeZone: "UTC" },
            h(QueryClientProvider, { client },
                h(SettingsForm, {
                    userId: "a",
                    latest,
                    defaults: { currency: "SAR", timeZone: "Asia/Riyadh" },
                    delivery: { zones: [{ id: "z", nameAr: "منطقة", nameEn: "Downtown" }], paymentMethods: ["CASH_ON_DELIVERY"] },
                    hasRefreshError: false,
                    onReload: async () => latest,
                }))),
    );
}

test("the page shows the saved restaurant in both languages, with nothing to save yet", () => {
    for (const locale of ["en", "ar"]) {
        const t = catalog(locale).Admin.Settings;
        const html = renderForm(locale, configured);
        const text = getText(html);

        for (const words of [t.title, t.info.currency, t.info.timezone, t.status.open, "31.20000, 29.90000", "Saved map address"]) {
            assert.ok(text.includes(words), `${locale}: ${words}`);
        }
        assert.match(html, /value="AED"/);
        assert.match(html, /value="Asia\/Dubai"/);
        assert.ok(text.includes(locale === "en" ? "Downtown" : "منطقة"));
        assert.ok(getButton(html, t.save).includes(' disabled=""'));
        assert.equal(text.includes(t.setup.title), false);
        assert.equal(text.includes(t.status.unsaved), false);
    }
    assert.ok(getText(renderForm("en", { ...configured, isOpen: false })).includes("Closed for orders"));
});

const pricingFields = ["latitude", "longitude", "pricePerKm", "minimumDeliveryFee"];
const without = (field) => ({ ...configured, [field]: null });
const zeros = { ...configured, latitude: 0, longitude: 0, pricePerKm: "0.00", minimumDeliveryFee: "0.00" };

test("distance pricing is on only with the location and both prices, and zero counts", () => {
    assert.equal(isDistancePricingConfigured(configured), true);
    assert.equal(isDistancePricingConfigured(zeros), true);
    assert.equal(isDistancePricingConfigured(unconfigured), false);
    for (const field of pricingFields) assert.equal(isDistancePricingConfigured(without(field)), false, field);
});

test("the page says which pricing is in effect, in both languages", () => {
    for (const locale of ["en", "ar"]) {
        const { distancePricing, zonePricing } = catalog(locale).Admin.Settings.money;
        const shown = (settings) => {
            const text = getText(renderForm(locale, settings));
            return [text.includes(distancePricing), text.includes(zonePricing)];
        };
        assert.deepEqual(shown(configured), [true, false], locale);
        assert.deepEqual(shown(zeros), [true, false], locale);
        assert.deepEqual(shown(unconfigured), [false, true], locale);
        for (const field of pricingFields) assert.deepEqual(shown(without(field)), [false, true], `${locale}: ${field}`);
    }
    const { money } = catalog("en").Admin.Settings;
    for (const words of ["road distance", "nearest whole Egyptian pound", "minimum delivery fee"]) {
        assert.ok(money.distancePricing.includes(words), words);
    }
});

test("what is typed but not saved doesn't change which pricing is shown as in effect", () => {
    const { distancePricing, zonePricing } = catalog("en").Admin.Settings.money;
    // The boxes hold one thing and the saved copy another
    function Card({ typed, saved }) {
        const form = useForm({ defaultValues: toFormValues(typed) });
        return h(FormProvider, form,
            h(OperationsCard, { opened: saved, saved, currency: "EGP", delivery: { zones: [], paymentMethods: [] }, isSaving: false }));
    }
    const shown = (typed, saved) =>
        getText(renderToStaticMarkup(
            h(NextIntlClientProvider, { locale: "en", messages: catalog("en"), timeZone: "UTC" }, h(Card, { typed, saved })),
        ));
    const none = { ...configured, pricePerKm: null, minimumDeliveryFee: null };

    assert.ok(shown(configured, none).includes(zonePricing));
    assert.ok(shown(none, configured).includes(distancePricing));
});

test("a restaurant with nothing saved shows the setup notice, defaults and no location", () => {
    const t = catalog("en").Admin.Settings;
    const html = renderForm("en", unconfigured);
    const text = getText(html);

    assert.ok(text.includes(t.setup.title));
    assert.ok(text.includes(t.Location.empty));
    assert.match(html, /value="SAR"/);
    assert.match(html, /value="Asia\/Riyadh"/);
    // Alexandria is only where the map opens
    assert.equal(text.includes(formatCoordinates(DEFAULT_CENTER)), false);
    assert.equal(getButton(html, t.Location.clear), undefined);
});

test("the map opens on Alexandria only while no place is picked", () => {
    assert.deepEqual(getView(null), { ...DEFAULT_CENTER, zoom: 12 });
    assert.deepEqual(getView({ latitude: 0, longitude: 0 }), { latitude: 0, longitude: 0, zoom: 16 });
});

// The hook inside a real form, in a tree that draws nothing
async function openLocation(t, opened = configured) {
    const globals = ["window", "HTMLIFrameElement", "IS_REACT_ACT_ENVIRONMENT"].map(
        (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)],
    );
    globalThis.window = globalThis;
    globalThis.HTMLIFrameElement = class {};
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const current = {};
    function Probe() {
        current.location = useRestaurantLocation(opened, false);
        return null;
    }
    function Form() {
        current.form = useForm({ defaultValues: toFormValues(opened) });
        return h(FormProvider, current.form, h(Probe));
    }
    const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
    const root = createRoot(Object.assign(node, { ownerDocument: { ...node, nodeType: 9 } }));
    t.after(async () => {
        try {
            await act(async () => root.unmount());
            await client.cancelQueries();
            // Let queued query notifications finish while React still has window.
            await new Promise((resolve) => notifyManager.schedule(resolve));
        } finally {
            for (const [key, original] of globals) {
                if (original) Object.defineProperty(globalThis, key, original);
                else delete globalThis[key];
            }
        }
    });
    await act(async () =>
        root.render(
            h(NextIntlClientProvider, { locale: "en", messages: catalog("en"), timeZone: "UTC" },
                h(QueryClientProvider, { client }, h(Form))),
        ),
    );
    return {
        get location() {
            return current.location;
        },
        changes: () => getSettingsChanges(current.form.getValues(), opened),
        values: () => current.form.getValues(),
        do: (work) => act(async () => work(current.location)),
    };
}
// Lets queries and React catch up, without waiting a fixed time
async function until(check) {
    for (let attempt = 0; attempt < 100 && !check(); attempt++) {
        await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.ok(check(), "it never happened");
}
const found = (name) => Response.json({ features: [{ id: "address.1", text: name, place_name: name, center: [29.9, 31.2] }] });

test("a picked place is rounded, looked up and sent with both coordinates", async (t) => {
    answer = () => found("12 New Street, Alexandria");
    const probe = await openLocation(t);
    assert.equal(probe.location.isUnsaved, false);

    let rounded;
    await probe.do((location) => (rounded = location.select({ latitude: 31.12345678, longitude: 29.76543212 })));
    assert.deepEqual(rounded, { latitude: 31.123457, longitude: 29.765432 });
    await until(() => probe.values().formattedAddress === "12 New Street, Alexandria");

    assert.equal(probe.location.isUnsaved, true);
    assert.deepEqual(probe.changes(), { ...rounded, formattedAddress: "12 New Street, Alexandria" });
    assert.match(requests[0].url, /^https:\/\/api\.maptiler\.com\/geocoding\/29\.765432%2C31\.123457\.json\?/);
});

test("a suggestion brings its own address, and an edit of other boxes leaves the place alone", async (t) => {
    const probe = await openLocation(t);
    await probe.do((location) => location.select({ latitude: 31.3, longitude: 30 }, "x".repeat(600)));
    assert.equal(probe.values().formattedAddress.length, 500);
    assert.equal(requests.length, 0);

    // Back to the saved place: nothing left to send, and its own address is back
    await probe.do((location) => location.select({ latitude: 31.2, longitude: 29.9 }, "Other words"));
    assert.equal(probe.values().formattedAddress, "Saved map address");
    assert.equal(probe.location.isUnsaved, false);
    assert.deepEqual(probe.changes(), {});
    assert.equal(probe.values().addressAr, "عنوان المطعم");
    assert.equal(probe.values().addressEn, "Restaurant street");
});

test("clearing the location keeps the written addresses", async (t) => {
    const probe = await openLocation(t);
    await probe.do((location) => location.clear());

    assert.equal(probe.location.location, null);
    assert.deepEqual(probe.changes(), { latitude: null, longitude: null, formattedAddress: null });
    assert.equal(probe.values().addressEn, "Restaurant street");
});

test("a failed address lookup keeps the coordinates", async (t) => {
    answer = () => Response.json({}, { status: 500 });
    const probe = await openLocation(t, unconfigured);
    assert.equal(probe.location.location, null);

    await probe.do((location) => location.select({ latitude: 31.25, longitude: 29.95 }));
    await until(() => probe.location.isAddressError);

    assert.deepEqual(probe.location.location, { latitude: 31.25, longitude: 29.95 });
    assert.deepEqual(probe.changes(), { latitude: 31.25, longitude: 29.95, formattedAddress: null });
});

test("a late address of an older place doesn't replace the newer one", async (t) => {
    const waiting = [];
    answer = () => new Promise((resolve) => waiting.push(resolve));
    const probe = await openLocation(t);

    await probe.do((location) => location.select({ latitude: 31.21, longitude: 29.91 }));
    await until(() => waiting.length === 1);
    await probe.do((location) => location.select({ latitude: 31.22, longitude: 29.92 }));
    await until(() => waiting.length === 2);
    await act(async () => waiting[1](found("Second place")));
    await until(() => probe.values().formattedAddress === "Second place");
    await act(async () => waiting[0](found("First place")));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    assert.equal(probe.values().formattedAddress, "Second place");
    assert.equal(probe.values().latitude, 31.22);
});

test("the browser's own location is used when asked, and a late answer is dropped", async (t) => {
    const asked = [];
    Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: { getCurrentPosition: (onSuccess, onError) => asked.push({ onSuccess, onError }) },
    });
    const places = [];
    const probe = await openLocation(t);
    const locate = () => probe.do((location) => location.locate((place) => places.push(place)));

    await locate();
    await until(() => asked.length === 1);
    await act(async () => asked[0].onSuccess({ coords: { latitude: 31.4, longitude: 29.7 } }));
    await until(() => places.length === 1);
    assert.deepEqual(places, [{ latitude: 31.4, longitude: 29.7 }]);

    // Picked by hand while the browser was still looking
    await locate();
    await until(() => asked.length === 2);
    await probe.do((location) => location.select({ latitude: 31.3, longitude: 30 }, "By hand"));
    await act(async () => asked[1].onSuccess({ coords: { latitude: 10, longitude: 10 } }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    assert.equal(places.length, 1);
    assert.equal(probe.values().latitude, 31.3);

    await locate();
    await until(() => asked.length === 3);
    await act(async () => asked[2].onError({ code: 1 }));
    await until(() => probe.location.locatingError);
    assert.equal(probe.location.locatingError.reason, "denied");
    assert.equal(probe.values().latitude, 31.3);
});
