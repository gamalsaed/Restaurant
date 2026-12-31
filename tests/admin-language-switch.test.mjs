// The language switch in the admin header. The router and the button are watched, not the browser
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const fakes = {
    "@/i18n/navigation":
        "export const useRouter = () => ({ replace: (href, options) => globalThis.replaced.push([href, options]) });" +
        "export const usePathname = () => globalThis.testPathname;",
    "@/components/ui/button":
        "import { createElement } from 'react';" +
        "export const Button = (props) => { globalThis.button = props; return createElement('button', props); };",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes ? { url: `stub:language:${specifier}`, shortCircuit: true } : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:language:")
            ? { format: "module", source: fakes[url.slice("stub:language:".length)], shortCircuit: true }
            : next(url, context),
});

const { AdminLanguageSwitch } = await load("app/[locale]/(admin)/_components/admin-language-switch.tsx");
const realFetch = globalThis.fetch;
let requests;

beforeEach(() => {
    globalThis.replaced = [];
    requests = 0;
    globalThis.fetch = async () => {
        requests++;
        throw new Error("The switch must not call the server");
    };
});
after(() => {
    globalThis.fetch = realFetch;
    for (const name of ["replaced", "button", "testPathname", "window"]) delete globalThis[name];
    return stop({ $disconnect() {} });
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
function render(locale, pathname) {
    globalThis.testPathname = pathname;
    return renderToStaticMarkup(
        h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(AdminLanguageSwitch)),
    );
}
function click(search) {
    globalThis.window = { location: { search } };
    globalThis.button.onClick();
}

test("it names the other language, in that language", () => {
    for (const [locale, other, name] of [["ar", "en", "English"], ["en", "ar", "العربية"]]) {
        const html = render(locale, "/admin");
        assert.match(html, new RegExp(`lang="${other}"`));
        assert.match(html, /type="button"/);
        // The name stays readable for screen readers when only the icon shows
        assert.ok(html.includes(`<span class="max-md:sr-only">${name}</span>`), locale);
        assert.match(html, /<svg[^>]*aria-hidden="true"/);
    }
});

test("switching keeps the page, its id, its page number and its filters", () => {
    for (const [locale, other] of [["ar", "en"], ["en", "ar"]]) {
        for (const [pathname, search] of [
            ["/admin", ""],
            ["/admin/orders/order_123", ""],
            ["/admin/customers", "?page=3&status=SUSPENDED&search=sara"],
            ["/admin/settings", "?tab=%D9%85"],
        ]) {
            render(locale, pathname);
            click(search);
            assert.deepEqual(globalThis.replaced.at(-1), [`${pathname}${search}`, { locale: other }]);
        }
    }
    assert.equal(globalThis.replaced.length, 8);
    // Only the address changes, nothing about the restaurant is saved
    assert.equal(requests, 0);
});
