// What the owner writes for the home page: the staff API, and what customers get from it
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, beforeEach, test } from "node:test";
import sharp from "sharp";
import { seedMenu } from "./fixtures.mjs";
import { prisma, send, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const homeRoute = await load("app/api/admin/home/route.ts");
const imagesRoute = await load("app/api/admin/home/images/route.ts");
const { default: Home } = await load("app/[locale]/(customer)/(home)/page.tsx");
const { getHomeContent } = await load("app/[locale]/(customer)/(home)/_services/home.service.ts");
const { Hero } = await load("shared/components/home/hero.tsx");
const { HomeBanners } = await load("app/[locale]/(customer)/(home)/_components/home-banners.tsx");
const { HomeSection } = await load("app/[locale]/(customer)/(home)/_components/home-section.tsx");
const { DiscountsSection } = await load("app/[locale]/(customer)/(home)/_components/discounts-section.tsx");
const { defaultHomeContent } = await load("shared/_utils/home-content.utils.ts");

let menu, admin;
before(async () => {
    menu = await seedMenu();
    admin = await signUp({ role: "admin", name: "Maryam" });
});
beforeEach(async () => {
    await prisma.homeContent.deleteMany();
    await prisma.auditEvent.deleteMany();
});
after(() => stop(prisma));

const both = (text) => ({ ar: `${text} ع`, en: text });
const image = (url = "/images/products/burger.jpg") => ({ url, alt: both("Food") });
const hero = (changes) => ({ eyebrow: both("Small"), title: both("Big\ntitle"), description: both("Words"), image: null, target: { type: "MENU" }, ...changes });
const banner = (changes) => ({ id: randomUUID(), isActive: true, title: both("Banner"), text: both("More"), image: image(), target: { type: "MENU" }, ...changes });
const content = (changes) => ({ ...defaultHomeContent, ...changes });
const toProduct = (slug) => ({ type: "PRODUCT", slug });
const toCategory = (slug) => ({ type: "CATEGORY", slug });

const open = async () => (await send(homeRoute, "GET", "/admin/home", { headers: admin.cookie })).data.data;
const save = (body, headers = admin.cookie) => send(homeRoute, "PATCH", "/admin/home", { headers, body });
async function saved(changes, version = null) {
    const { status, data } = await save({ content: content(changes), expected: { version } });
    assert.equal(status, 200, JSON.stringify(data));
    return data.data;
}

// The parts of the page, without running them
function getParts(node, parts = []) {
    if (Array.isArray(node)) for (const child of node) getParts(child, parts);
    else if (node?.props) {
        parts.push(node);
        getParts(node.props.children, parts);
    }
    return parts;
}
async function show() {
    const parts = getParts(await Home());
    const find = (type) => parts.find((part) => part.type === type)?.props;
    const names = new Map([[HomeBanners, () => "banners"], [DiscountsSection, () => "discounts"], [HomeSection, ({ title }) => title]]);
    return {
        hero: find(Hero),
        banners: find(HomeBanners)?.banners ?? [],
        sections: parts.flatMap(({ type, props }) => names.get(type)?.(props) ?? []),
    };
}

test("nothing saved shows the built-in page", async () => {
    assert.deepEqual((await open()).content, defaultHomeContent);
    assert.equal((await open()).version, null);
    const page = await show();
    assert.deepEqual([page.hero.title, page.hero.image, page.hero.href], ["hero.title", undefined, "/menu"]);
    assert.equal(page.hero.fallback.url, "/images/hero.jpg");
    assert.deepEqual([page.banners, page.sections], [[], ["discounts", "categories", "featured"]]);
});

test("a save shows to customers in their language, in the chosen order", async () => {
    globalThis.revalidatedTags = [];
    const sections = ["featured", "banners", "categories", "discounts", "combos"].map((name) => ({ name, isVisible: name !== "categories" }));
    await saved({ hero: hero({ image: image(), target: toCategory("kebda") }), banners: [banner({ target: toProduct("hawawshi") })], sections });
    assert.deepEqual(globalThis.revalidatedTags, [["home", { expire: 0 }]]);
    delete globalThis.revalidatedTags;

    const page = await show();
    assert.deepEqual([page.hero.title, page.hero.href], ["Big\ntitle", "/menu?category=kebda"]);
    assert.deepEqual(page.hero.image, { url: "/images/products/burger.jpg", alt: "Food" });
    assert.deepEqual(page.banners.map(({ title, href }) => [title, href]), [["Banner", "/products/hawawshi"]]);
    assert.deepEqual(page.sections, ["featured", "banners", "discounts"]);
});

test("a banner for something customers can't open is hidden, and comes back with it", async () => {
    await saved({
        hero: hero({ target: toProduct("hummus") }),
        banners: [banner({ target: toProduct("hummus") }), banner({ target: toCategory("sides") }), banner({ title: both("Menu") })],
    });
    const titles = async () => (await show()).banners.map(({ title }) => title);
    assert.deepEqual(await titles(), ["Banner", "Banner", "Menu"]);
    const product = { where: { id: menu.hummus.id } };
    for (const data of [{ isAvailable: false }, { status: "ARCHIVED" }, { status: "DRAFT" }]) {
        await prisma.product.update({ ...product, data });
        assert.deepEqual(await titles(), ["Banner", "Menu"], JSON.stringify(data));
        assert.equal((await show()).hero.href, "/menu");
        await prisma.product.update({ ...product, data: { isAvailable: true, status: "PUBLISHED" } });
    }
    const category = { where: { slug: "sides" } };
    await prisma.category.update({ ...category, data: { isActive: false } });
    assert.deepEqual(await titles(), ["Menu"]);
    await prisma.category.update({ ...category, data: { isActive: true } });
    assert.deepEqual(await titles(), ["Banner", "Banner", "Menu"]);
});

test("what is off never leaves the server", async () => {
    await saved({
        banners: [banner({ isActive: false, title: both("Secret") }), banner()],
        sections: defaultHomeContent.sections.map(({ name }) => ({ name, isVisible: name === "banners" })),
    });
    const shown = await getHomeContent();
    assert.ok(!JSON.stringify(shown).includes("Secret"));
    assert.deepEqual([shown.banners.length, shown.sections], [1, ["banners"]]);
});

test("a lost picture keeps its texts, and unusable content shows the built-in page", async () => {
    const old = "https://old.example/storage/v1/object/public/images/a.webp";
    await prisma.homeContent.create({ data: { content: content({ hero: hero({ image: image(old) }), banners: [banner({ image: image(old) })] }) } });
    const page = await show();
    assert.deepEqual([page.hero.title, page.hero.image, page.banners[0].title, page.banners[0].image], ["Big\ntitle", undefined, "Banner", undefined]);

    await prisma.homeContent.updateMany({ data: { content: { hero: "x" } } });
    assert.equal((await show()).hero.title, "hero.title");
    // The staff can still replace it
    const { version, content: opened } = await open();
    assert.deepEqual(opened, defaultHomeContent);
    await saved({ hero: hero() }, version);
});

test("only complete texts, our own pictures and places in the menu are saved", async () => {
    const twice = banner();
    const sections = defaultHomeContent.sections;
    const bad = {
        "no English": { hero: hero({ title: { ar: "عنوان", en: " " } }) },
        "one language": { hero: hero({ title: { ar: "عنوان" } }) },
        "too long": { banners: [banner({ title: both("x".repeat(61)) })] },
        "three lines": { hero: hero({ title: both("a\nb\nc") }) },
        "a line break in a line": { hero: hero({ eyebrow: both("a\nb") }) },
        "a control character": { hero: hero({ description: both("a\u0000") }) },
        "no picture": { banners: [banner({ image: image("") })] },
        "someone else's picture": { banners: [banner({ image: image("https://evil.example/a.jpg") })] },
        "a script as a picture": { hero: hero({ image: image("javascript:alert(1)") }) },
        "no alt": { banners: [banner({ image: { url: "/images/a.jpg", alt: { ar: "", en: "" } } })] },
        "an address": { banners: [banner({ target: { type: "URL", url: "https://evil.example" } })] },
        "a path as a slug": { banners: [banner({ target: toProduct("../../evil") })] },
        "an extra field": { hero: hero({ price: 5 }) },
        "four banners": { banners: [banner(), banner(), banner(), banner()] },
        "the same banner twice": { banners: [twice, twice] },
        "a missing section": { sections: sections.slice(1) },
        "a section twice": { sections: [...sections.slice(1), sections[1]] },
    };
    for (const [name, changes] of Object.entries(bad)) {
        assert.equal((await save({ content: content(changes), expected: { version: null } })).status, 400, name);
    }
    assert.equal((await save({ content: content() })).status, 400);
    for (const target of [toProduct("nope"), toCategory("nope")]) {
        assert.equal((await save({ content: content({ banners: [banner({ target })] }), expected: { version: null } })).status, 404);
    }
    assert.equal(await prisma.homeContent.count(), 0);
    // Tags are only text
    assert.equal((await saved({ hero: hero({ description: both("<b>x</b>") }) })).content.hero.description.en, "<b>x</b>");
});

test("an old copy can't replace a newer one", async () => {
    const first = await saved({ hero: hero() });
    const second = await saved({}, first.version);
    assert.notEqual(second.version, first.version);
    for (const version of [null, first.version]) {
        const { status, data } = await save({ content: content({ hero: hero() }), expected: { version } });
        assert.deepEqual([status, data.code], [409, "HOME_CHANGED"]);
    }
    assert.equal((await open()).content.hero, null);

    await prisma.homeContent.deleteMany();
    const answers = await Promise.all([1, 2].map(() => save({ content: content({ hero: hero() }), expected: { version: null } })));
    assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
});

test("the history says which part changed, without its texts", async () => {
    const { version } = await saved({ hero: hero({ title: both("Private words") }) });
    const next = await saved({ hero: hero({ title: both("Private words") }), banners: [banner()] }, version);
    // The same again changes nothing
    await saved({ hero: next.content.hero, banners: next.content.banners }, next.version);
    const events = await prisma.auditEvent.findMany({ orderBy: { id: "asc" } });
    assert.deepEqual(events.map(({ entity, action, actorName }) => [entity, action, actorName]), Array(2).fill(["HOME", "UPDATED", "Maryam"]));
    assert.deepEqual(events.map(({ changes }) => changes.map(({ field }) => field)), [["homeHero"], ["homeBanners"]]);
    assert.ok(!JSON.stringify(events).includes("Private words"));
});

// ---------- Pictures ----------

const storage = "https://project.supabase.co";
const realFetch = globalThis.fetch;
afterEach(() => {
    globalThis.fetch = realFetch;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
});

test("a home picture is stored larger than a menu one, in its own folder", async () => {
    const file = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    const upload = (headers) => send(imagesRoute, "POST", "/admin/home/images", { headers, text: file });
    assert.equal((await upload(admin.cookie)).status, 503);

    process.env.NEXT_PUBLIC_SUPABASE_URL = storage;
    process.env.SUPABASE_SECRET_KEY = "test-only-key";
    let stored;
    globalThis.fetch = async (url, { body }) => {
        stored = Buffer.from(body);
        return Response.json({});
    };
    const menuStaff = await signUp({ role: "menu_manager" });
    assert.equal((await upload(menuStaff.cookie)).status, 403);
    assert.equal(stored, undefined);

    const { status, data } = await upload(admin.cookie);
    assert.equal(status, 201);
    assert.match(data.data.imageUrl.slice(`${storage}/storage/v1/object/public/images/`.length), /^home\/[0-9a-f-]{36}\.webp$/);
    const { format, width, height } = await sharp(stored).metadata();
    assert.deepEqual([format, width, height], ["webp", 1920, 960]);
});
