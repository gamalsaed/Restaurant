// The customer's colors: every window of theirs has them, and nothing of the staff's or the driver's does.
// A window opens at the end of the page, outside the layout that has the class, so each one needs its own
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { after, test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, stop } from "./setup.mjs";

const ts = createRequire(import.meta.url)("typescript");
after(() => stop({ $disconnect() {} }));

// The bell's window as if it is open, with nothing in it
const popover = "features/notifications/_components/notifications-popover.tsx";
const fakes = {
    "@/components/ui/popover":
        "import { cloneElement, createElement } from 'react';" +
        "export const Popover = ({ children }) => children;" +
        "export const PopoverTrigger = ({ render, children }) => cloneElement(render, {}, children);" +
        "export const PopoverContent = ({ className, children }) => createElement('section', { className }, children);" +
        "export const PopoverTitle = ({ children }) => createElement('h2', null, children);",
    "../_hooks/use-notifications": "export const useNotifications = () => ({ isEnabled: false, isPending: false, error: null, refetch() {} });",
    "../_hooks/use-notification-sound": "export const useNotificationSound = () => {};",
    "./notification-sound-toggle": "export const NotificationSoundToggle = () => null;",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes && context.parentURL?.endsWith("notifications-popover.tsx")
            ? { url: `stub:theme:${specifier}`, shortCircuit: true }
            : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:theme:")
            ? { format: "module", source: fakes[url.slice("stub:theme:".length)], shortCircuit: true }
            : next(url, context),
});

const src = path.resolve(import.meta.dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
const files = fs
    .readdirSync(src, { recursive: true })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".tsx") && !file.startsWith("components/ui/"));
const isStaff = (file) => /^app\/\[locale\]\/\((admin|driver)\)\//.test(file);

// DialogContent, SheetContent and the like, or a part of Base UI used directly
const isWindow = (name) =>
    /^(Dialog|AlertDialog|Sheet|Drawer|Popover|HoverCard|Tooltip|Select|Combobox|ContextMenu|DropdownMenu(Sub)?)Content$/.test(name) ||
    /\.Popup$/.test(name);
function getWindows(file) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const windows = [];
    const visit = (node) => {
        if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && isWindow(node.tagName.getText())) {
            const className = node.attributes.properties.find((property) => property.name?.getText() === "className");
            windows.push(className?.getText() ?? "");
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return windows;
}

// Shared with the staff's map, so it keeps the general colors
const exceptions = ["shared/components/address-editor/address-search.tsx"];

test("every window a customer can open has the customer's colors", () => {
    const found = files.filter((file) => !isStaff(file) && getWindows(file).length > 0);
    // If this finds nothing, it checks nothing
    for (const name of ["product-overlay", "cart-sheet", "navbar-menu", "unconfirmed-order-dialog", "delete-address-button", "reorder-dialog", "notifications-popover"]) {
        assert.ok(found.some((file) => file.endsWith(`/${name}.tsx`)), name);
    }
    for (const file of found.filter((file) => !exceptions.includes(file))) {
        for (const className of getWindows(file)) assert.match(className, /\bcustomer-theme\b/, file);
    }
});

test("the staff and the drivers never get them, except in the preview of the home page", () => {
    const themed = files.filter((file) => isStaff(file) && read(file).includes("customer-theme"));
    assert.deepEqual(themed, ["app/[locale]/(admin)/admin/home/_components/home-preview.tsx"]);
    for (const group of ["customer", "auth"]) assert.match(read(`app/[locale]/(${group})/layout.tsx`), /\bcustomer-theme\b/);
    // Around everyone's pages it would reach the staff too
    assert.doesNotMatch(read("app/[locale]/layout.tsx"), /customer-theme/);
});

test("the bell is used by both, and only the customer's window has the colors", async () => {
    const { NotificationsPopover } = await load(popover);
    const messages = JSON.parse(fs.readFileSync(new URL("../messages/en.json", import.meta.url)));
    for (const variant of ["customer", "admin"]) {
        const html = renderToStaticMarkup(
            h(NextIntlClientProvider, { locale: "en", messages, timeZone: "UTC" },
                h(QueryClientProvider, { client: new QueryClient() },
                    h(NotificationsPopover, { userId: "u1", audience: variant, variant, viewAllHref: "/all", ordersHref: "/orders" }))),
        );
        const [, className] = html.match(/<section class="([^"]*)"/);
        assert.equal(className.split(" ").includes("customer-theme"), variant === "customer", variant);
    }
});

test("the class changes the general colors, and leaves the staff's as they were", () => {
    const css = read("app/globals.css").replaceAll("\r\n", "\n");
    const getColors = (selector) => {
        const [, block] = css.match(new RegExp(`^${selector} \\{\\n([^}]*)\\}`, "m"));
        return Object.fromEntries([...block.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]));
    };
    const [general, customer] = [getColors(":root"), getColors("\\.customer-theme")];
    assert.ok(Object.keys(customer).length > 0);
    // A name that isn't in the general list would change nothing
    for (const name of Object.keys(customer)) {
        assert.ok(name in general, name);
        assert.notEqual(customer[name], general[name], name);
    }
    assert.deepEqual([general["--background"], general["--primary"], general["--cream"]], ["#FAF8F5", "#AD1719", "#F5E2C5"]);
    // "inline" is what makes a color follow the nearest class and not the top of the page
    assert.match(css, /@theme inline \{[^}]*--color-primary: var\(--primary\);/);
});
