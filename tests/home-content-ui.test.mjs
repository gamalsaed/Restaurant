// The home page editor: what it shows, what it sends, and the parts customers see too.
// There is no DOM here, so clicks, dragging and the keyboard are not covered
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, MutationObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const page = "app/[locale]/(admin)/admin/home";
const { HomeForm } = await load(`${page}/_components/home-form.tsx`);
const { TargetSelect } = await load(`${page}/_components/target-select.tsx`);
const { homeOptions, saveHomeOptions } = await load(`${page}/_hooks/use-home.ts`);
const { fromTargetValue, getErrors, newBanner, newHero, toTargetValue } = await load(`${page}/_utils/home-form.utils.ts`);
const { withPhotos } = await load(`${page}/_services/home-client.service.ts`);
const { newHomeContentSchema } = await load("shared/_schemas/home-content.schema.ts");
const { defaultHomeContent } = await load("shared/_utils/home-content.utils.ts");
const { BannerCard } = await load("shared/components/home/banner-card.tsx");
const { Hero } = await load("shared/components/home/hero.tsx");

const realFetch = globalThis.fetch;
let client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    requests = [];
    // No test may reach a real server
    globalThis.fetch = async (url, { method, body }) => {
        requests.push({ url, method, body });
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
    ).replace(/&#x27;/g, "'");

const defaults = Object.fromEntries(["ar", "en"].map((locale) => {
    const { orderNow, ...hero } = messages(locale).HomePage.hero;
    return [locale, { ...hero, buttonText: orderNow }];
}));
const targets = { categories: [{ slug: "kebda", nameAr: "الكبدة", nameEn: "Liver" }], products: [{ slug: "burger", nameAr: "برجر", nameEn: null }] };
const both = (text) => ({ ar: `${text} ع`, en: text });
const image = { url: "/images/a.jpg", alt: both("Food") };
const banner = (changes) => ({ ...newBanner(), isActive: true, title: both("Friday"), text: both("Words"), image, ...changes });
const show = (locale, content) =>
    render(locale, h(HomeForm, {
        userId: "a1", defaults, hasRefreshError: false, onReload: async () => undefined,
        latest: { content: { ...defaultHomeContent, ...content }, version: null, targets },
    }));

test("the editor and its preview open in both languages", () => {
    for (const locale of ["ar", "en"]) {
        const t = messages(locale).Admin.Home;
        const plain = show(locale, {});
        for (const words of [t.title, t.save, t.Hero.builtIn, t.Banners.empty, ...Object.values(t.Sections.names)]) assert.ok(plain.includes(words), words);
        const full = show(locale, { hero: newHero(defaults), banners: [banner(), banner({ target: { type: "PRODUCT", slug: "gone" } })] });
        assert.ok(full.includes(t.Hero.resetTitle) || full.includes(t.Hero.reset));
        assert.ok(full.includes(t.Banners.missing));
        assert.ok(full.includes("Friday"));
    }
});

test("both languages have the same words", () => {
    const getKeys = (value, path = "") =>
        typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, inner]) => getKeys(inner, `${path}.${key}`));
    assert.deepEqual(getKeys(messages("ar").Admin.Home), getKeys(messages("en").Admin.Home));
    assert.deepEqual(getKeys(messages("ar").HomePage), getKeys(messages("en").HomePage));
});

test("the built-in texts can be saved as they are, and a new banner can't", () => {
    const check = (changes) => newHomeContentSchema.safeParse({ ...defaultHomeContent, ...changes });
    assert.ok(check({ hero: newHero(defaults) }).success);
    assert.equal(newBanner().isActive, false);
    const errors = getErrors(check({ banners: [{ ...banner(), title: { ar: "", en: "x\u0000" }, image: { ...image, url: "" } }] }).error);
    assert.deepEqual(errors, { "banners.0.title.ar": "required", "banners.0.title.en": "invalid", "banners.0.image.url": "image" });
});

test("a choice of the list turns into a place and back, and a gone one says so", () => {
    for (const target of [{ type: "MENU" }, { type: "CATEGORY", slug: "kebda" }, { type: "PRODUCT", slug: "a-b" }]) {
        assert.deepEqual(fromTargetValue(toTargetValue(target)), target);
    }
    const select = (target) => render("en", h(TargetSelect, { label: "Opens", target, targets, missingHint: "It is gone", onChange() {} }));
    assert.ok(!select({ type: "CATEGORY", slug: "kebda" }).includes("It is gone"));
    assert.ok(select({ type: "CATEGORY", slug: "gone" }).includes("It is gone"));
});

test("pictures are uploaded once before the page, and a failed upload saves nothing", async () => {
    const photo = new Blob(["x"], { type: "image/png" });
    const one = banner();
    const save = { content: { ...defaultHomeContent, banners: [one] }, photos: { [one.id]: photo }, version: null };
    const execute = () => new MutationObserver(client, saveHomeOptions(client, "a1")).mutate(save);
    // It passes the checks before it has an address
    assert.ok(newHomeContentSchema.safeParse(withPhotos(save.content, save.photos)).success);

    for (const [status, code] of [[503, "IMAGE_UPLOADS_OFF"], [500, "IMAGE_FAILED"], [403, undefined]]) {
        requests = [];
        answer = () => Response.json({}, { status });
        await assert.rejects(execute(), (error) => error.code === code);
        assert.deepEqual(requests.map(({ url }) => url), ["/api/admin/home/images"]);
    }

    requests = [];
    const url = "/images/new.webp";
    answer = ({ url: path }) =>
        path.endsWith("/images") ? Response.json({ success: true, data: { imageUrl: url } }) : Response.json({ code: "HOME_CHANGED" }, { status: 409 });
    await assert.rejects(execute(), (error) => error.code === "HOME_CHANGED");
    const saved = { success: true, data: { content: defaultHomeContent, version: "2027-01-01T00:00:00.000Z", targets } };
    answer = () => Response.json(saved);
    await execute();
    assert.deepEqual(requests.map(({ url, method }) => [url, method]), [["/api/admin/home/images", "POST"], ["/api/admin/home", "PATCH"], ["/api/admin/home", "PATCH"]]);
    const body = JSON.parse(requests[2].body);
    assert.deepEqual([body.content.banners[0].image, body.expected], [{ ...image, url }, { version: null }]);
    assert.deepEqual(client.getQueryData(homeOptions("a1").queryKey), saved);
});

test("customers get plain text, a picture or its place, and the link", () => {
    const card = render("en", h(BannerCard, { title: "<b>x</b>", text: "Words", href: "/products/burger" }));
    assert.ok(card.includes("&lt;b&gt;") && card.includes('href="/products/burger"') && !card.includes("<img"));
    const hero = (props) => render("en", h(Hero, { eyebrow: "a", title: "b\nc", description: "d", buttonText: "Go", href: "/menu", fallback: { url: "/images/hero.jpg", alt: "Old" }, ...props }));
    assert.match(hero({}), /<img[^>]*src="\/images\/hero\.jpg"[^>]*alt="Old"/);
    assert.match(hero({ image: { url: "/images/new.jpg", alt: "New" } }), /<img[^>]*src="\/images\/new\.jpg"[^>]*alt="New"/);
});
