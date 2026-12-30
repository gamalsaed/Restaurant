// What the confirmation window does around a request. The window itself and its form are faked,
// there is no browser to click in
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { load, stop } from "./setup.mjs";

// The "stub:" start lets setup.mjs find "react" for them
const fakes = {
    "@/components/ui/alert-dialog":
        "export const AlertDialog = (props) => { globalThis.dialog = props; return props.children; };" +
        "export const AlertDialogContent = ({ children }) => children;",
    // Counts how often a new, empty form appears
    "./account-action-form":
        "import { useState } from 'react';" +
        "export const AccountActionForm = (props) => { useState(() => globalThis.forms++); globalThis.form = props; return null; };",
    sonner:
        "export const toast = { success: (text) => globalThis.toasts.push(['success', text])," +
        " error: (text) => globalThis.toasts.push(['error', text]) };",
    "@/i18n/navigation": "export const useRouter = () => ({ push: (href) => globalThis.pushed.push(href) });",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes ? { url: `stub:dialog:${specifier}`, shortCircuit: true } : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:dialog:")
            ? { format: "module", source: fakes[url.slice("stub:dialog:".length)], shortCircuit: true }
            : next(url, context),
});

const { AccountActionDialog } = await load(
    "app/[locale]/(admin)/admin/customers/[customerId]/_components/account-action-dialog.tsx",
);
const messages = JSON.parse(fs.readFileSync(new URL("../messages/en.json", import.meta.url)));
const t = messages.Admin.Customers.Details.Actions;

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
const container = () => Object.assign({ ...node }, { ownerDocument: { ...node, nodeType: 9 } });

const customer = (data) => ({
    id: "c1", number: 7, name: "Sara", email: "sara@example.com", phoneNumber: null, version: "2026-06-27T12:00:00.000Z",
    accountStatus: "ACTIVE", suspension: null, createdAt: "2026-06-01T10:00:00.000Z", archivedAt: null, canManage: true, addresses: [], ...data,
});
const expected = { version: "2026-06-27T12:00:00.000Z", status: "ACTIVE", isSuspended: false };
const later = "2026-06-27T13:00:00.000Z";
const suspendedLater = customer({ version: later, accountStatus: "SUSPENDED", suspension: { reason: "Other", until: null } });

const realFetch = globalThis.fetch;
let root, client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    root = createRoot(container());
    requests = [];
    Object.assign(globalThis, { forms: 0, toasts: [], pushed: [], form: undefined, dialog: undefined });
    globalThis.fetch = async (url, { body }) => {
        requests.push({ url, body: JSON.parse(body) });
        return answer();
    };
});
afterEach(async () => {
    await act(async () => root.unmount());
    client.clear();
});
after(() => {
    globalThis.fetch = realFetch;
    return stop({ $disconnect() {} });
});

// TanStack Query tells React about changes a moment later
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

// The dialog with the state the account card keeps for it
async function open(action, { live = customer(), onReload = async () => undefined } = {}) {
    function Card({ current }) {
        const [review, setReview] = useState({ action, reviewed: live });
        const [isOpen, setOpen] = useState(true);
        return h(AccountActionDialog, {
            userId: "a",
            customer: current,
            review,
            onReview: (latest) => setReview((value) => ({ ...value, reviewed: latest })),
            isOpen,
            setOpen,
            onReload,
            listHref: "/admin/customers?page=2",
        });
    }
    const show = (current) =>
        act(async () =>
            root.render(
                h(QueryClientProvider, { client },
                    h(NextIntlClientProvider, { locale: "en", messages, timeZone: "UTC" }, h(Card, { current }))),
            ),
        );
    await show(live);
    return { refresh: show };
}

const confirm = async (change = {}) => {
    await act(async () => globalThis.form.onConfirm({ action: globalThis.form.action, expected, ...change }));
    await settle();
};
const answered = (accountStatus) => () => Response.json({ success: true, data: { id: "c1", accountStatus, version: later } });
const refuses = (status, code) => () => Response.json({ error: "No", code }, { status });

test("two quick confirmations send one request, and the window stays while it is sent", async () => {
    let reply;
    answer = () => new Promise((resolve) => (reply = resolve));
    await open("suspend");
    const change = { action: "suspend", reason: "Spam", expected };
    await act(async () => {
        globalThis.form.onConfirm(change);
        globalThis.form.onConfirm(change);
    });
    await settle();
    assert.equal(requests.length, 1);
    assert.equal(globalThis.form.isPending, true);

    await act(async () => globalThis.dialog.onOpenChange(false));
    assert.equal(globalThis.dialog.open, true);

    reply(answered("SUSPENDED")());
    await settle();
    assert.equal(globalThis.dialog.open, false);
    assert.deepEqual(globalThis.toasts, [["success", t.success.suspend]]);
    assert.deepEqual(globalThis.pushed, []);

    // A late click while the window fades out
    await confirm({ reason: "Spam" });
    assert.equal(requests.length, 1);
});

test("archiving goes back to the same list", async () => {
    answer = answered("ARCHIVED");
    await open("archive");
    await confirm();
    assert.deepEqual(globalThis.pushed, ["/admin/customers?page=2"]);
    assert.deepEqual(globalThis.toasts, [["success", t.success.archive]]);
});

test("a restore says when the account is still suspended", async () => {
    answer = answered("SUSPENDED");
    await open("restore", { live: customer({ accountStatus: "ARCHIVED", archivedAt: later }) });
    await confirm();
    assert.deepEqual(globalThis.toasts, [["success", t.success.restoredSuspended]]);
});

test("a change that arrives while the window is open never replaces what was reviewed", async () => {
    const page = await open("archive");
    assert.equal(globalThis.form.isStale, false);
    await page.refresh(suspendedLater);
    assert.equal(globalThis.form.isStale, true);
    assert.equal(globalThis.form.error, t.errors.stale);
    assert.deepEqual(globalThis.form.reviewed, customer());
    assert.equal(globalThis.forms, 1);
});

test("after a conflict the admin reviews the latest account and confirms again", async () => {
    answer = refuses(409, "CUSTOMER_CHANGED");
    const page = await open("archive", { onReload: async () => suspendedLater });
    await confirm();
    assert.deepEqual(
        [globalThis.dialog.open, globalThis.form.isStale, globalThis.form.error],
        [true, true, t.errors.stale],
    );
    // The page loads the account again by itself, the window still shows what was reviewed
    await page.refresh(suspendedLater);
    assert.deepEqual(globalThis.form.reviewed, customer());

    await act(async () => globalThis.form.onReload());
    await settle();
    assert.deepEqual(globalThis.form.reviewed, suspendedLater);
    assert.equal(globalThis.form.error, undefined);
    // An empty form again, so nothing typed or ticked before counts
    assert.equal(globalThis.forms, 2);
    // Looking again sends nothing
    assert.equal(requests.length, 1);
});

test("after a lost answer the account is checked before anything is sent again", async () => {
    answer = () => Promise.reject(new TypeError("Offline"));
    let latest;
    await open("suspend", { onReload: async () => latest });
    await confirm({ reason: "Spam" });
    assert.deepEqual([globalThis.form.needsCheck, globalThis.form.error], [true, t.errors.unknown]);

    // The check fails too, so it stays
    await act(async () => globalThis.form.onReload());
    await settle();
    assert.equal(globalThis.form.needsCheck, true);

    latest = customer();
    await act(async () => globalThis.form.onReload());
    await settle();
    assert.deepEqual([globalThis.form.needsCheck, globalThis.form.error], [false, undefined]);

    // Now it can be sent again
    answer = answered("SUSPENDED");
    await confirm({ reason: "Spam" });
    assert.equal(requests.length, 2);
    assert.equal(globalThis.dialog.open, false);
});

test("active orders keep the window open with the reason", async () => {
    answer = refuses(409, "CUSTOMER_HAS_ACTIVE_ORDERS");
    await open("archive");
    await confirm();
    assert.deepEqual([globalThis.dialog.open, globalThis.form.error], [true, t.errors.activeOrders]);
    assert.deepEqual(globalThis.toasts, []);
});

test("a customer who is gone closes the window", async () => {
    answer = refuses(404);
    await open("archive");
    await confirm();
    assert.equal(globalThis.dialog.open, false);
    assert.deepEqual(globalThis.toasts, [["error", t.missing]]);
    assert.deepEqual(globalThis.pushed, []);
});
