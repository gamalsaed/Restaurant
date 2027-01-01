// The customer's navbar: which links a guest and a signed-in customer get, and which one is marked as the current page
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

// The session is chosen by each test, and the phone menu is drawn as if it is open
const fakes = {
    "@/lib/auth-clinet": "export const authClient = { useSession: () => globalThis.testSession };",
    "@/components/ui/dropdown-menu":
        "import { cloneElement, createElement } from 'react';" +
        "export const DropdownMenu = ({ children }) => children;" +
        "export const DropdownMenuTrigger = ({ render, children }) => cloneElement(render, {}, children);" +
        "export const DropdownMenuContent = ({ children }) => createElement('div', null, children);" +
        "export const DropdownMenuItem = ({ render, children }) => render ? cloneElement(render, {}, children) : createElement('span', null, children);",
    "@/features/notifications/_components/notifications-popover":
        "import { createElement } from 'react';" +
        "export const NotificationsPopover = ({ userId, audience, variant }) => createElement('i', { title: [userId, audience, variant].join() });",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes ? { url: `stub:navbar:${specifier}`, shortCircuit: true } : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:navbar:")
            ? { format: "module", source: fakes[url.slice("stub:navbar:".length)], shortCircuit: true }
            : next(url, context),
});

const components = "app/[locale]/(customer)/_components";
const { NavbarLinks } = await load(`${components}/navbar-links.tsx`);
const { NavbarMenu } = await load(`${components}/navbar-menu.tsx`);
const { NavbarAccount } = await load(`${components}/navbar-account.tsx`);

const guest = { data: null, isPending: false };
const loading = { data: null, isPending: true };
const customer = { data: { user: { id: "c1" } }, isPending: false };
beforeEach(() => {
    globalThis.testSession = guest;
    globalThis.testPathname = "/";
});
after(() => {
    delete globalThis.testSession;
    delete globalThis.testPathname;
    return stop({ $disconnect() {} });
});

const messages = (locale) => JSON.parse(fs.readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)));
const render = (component, locale = "en") =>
    renderToStaticMarkup(h(NextIntlClientProvider, { locale, messages: messages(locale), timeZone: "UTC" }, h(component)));
// Each link as its address, its words, and if it is the current page
const linksIn = (html) =>
    [...html.matchAll(/<a ([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, content]) => [
        attributes.match(/href="([^"]*)"/)[1],
        content.replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]*>/g, ""),
        attributes.includes('aria-current="page"'),
    ]);

test("the bar has the orders only for a signed-in customer, in both languages", () => {
    globalThis.testPathname = "/contact";
    for (const locale of ["ar", "en"]) {
        const { home, menu, orders } = messages(locale).Navbar;
        const shared = [["/", home, false], ["/menu", menu, false]];
        for (const session of [guest, loading]) {
            globalThis.testSession = session;
            assert.deepEqual(linksIn(render(NavbarLinks, locale)), shared);
        }
        globalThis.testSession = customer;
        assert.deepEqual(linksIn(render(NavbarLinks, locale)), [...shared, ["/account/orders", orders, false]]);
    }
});

test("only the page that is open is marked, with the pages inside it", () => {
    globalThis.testSession = customer;
    for (const [pathname, current] of [
        ["/", ["/"]],
        ["/menu", ["/menu"]],
        ["/account/orders", ["/account/orders"]],
        ["/account/orders/o1", ["/account/orders"]],
        // None of these is inside a link of the bar, even when the address starts the same
        ["/account", []],
        ["/menus", []],
        ["/products/salad", []],
        ["/cart", []],
    ]) {
        globalThis.testPathname = pathname;
        const marked = linksIn(render(NavbarLinks)).filter(([, , isCurrent]) => isCurrent).map(([href]) => href);
        assert.deepEqual(marked, current, pathname);
    }
});

test("the phone menu offers signing in to a guest, and the orders and account to a customer", () => {
    for (const locale of ["ar", "en"]) {
        const { menu, signIn, orders, account, openMenu, otherLanguage } = messages(locale).Navbar;
        const show = (session) => {
            globalThis.testSession = session;
            const html = render(NavbarMenu, locale);
            assert.ok(html.includes(`aria-label="${openMenu}"`) && html.includes(otherLanguage));
            return linksIn(html).map(([href, text]) => [href, text]);
        };
        assert.deepEqual(show(guest), [["/menu", menu], ["/sign-in", signIn]]);
        assert.deepEqual(show(customer), [["/menu", menu], ["/account/orders", orders], ["/account", account]]);
    }
});

test("the account: sign in for a guest, nothing to see while loading, then the account and its notifications", () => {
    const { signIn, account } = messages("en").Navbar;
    const show = (session) => {
        globalThis.testSession = session;
        return render(NavbarAccount);
    };
    assert.deepEqual(linksIn(show(guest)), [["/sign-in", signIn, false]]);
    assert.doesNotMatch(show(guest), /[" ]invisible[" ]/);
    // The link keeps its place, so the bar doesn't jump
    assert.match(show(loading), /[" ]invisible[" ]/);

    const html = show(customer);
    assert.deepEqual(linksIn(html), [["/account", account, false]]);
    assert.ok(html.includes('title="c1,customer,customer"'));
});
