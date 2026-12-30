// What the driver's confirmation window and availability switch do around a request. The window itself
// and its form are faked, there is no browser to click in
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { after, afterEach, beforeEach, test } from "node:test";
import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { load, stop } from "./setup.mjs";

// The "stub:" start lets setup.mjs find "react" for them
const fakes = {
    "@/components/ui/alert-dialog":
        "export const AlertDialog = (props) => { globalThis.dialog = props; return props.children; };" +
        "export const AlertDialogContent = ({ children }) => children;",
    "./account-action-form": "export const AccountActionForm = (props) => { globalThis.form = props; return null; };",
    sonner:
        "export const toast = { success: (text) => globalThis.toasts.push(['success', text])," +
        " error: (text) => globalThis.toasts.push(['error', text]) };",
    "@/i18n/navigation": "export const useRouter = () => ({ push: (href) => globalThis.pushed.push(href) });",
};
registerHooks({
    resolve: (specifier, context, next) =>
        specifier in fakes ? { url: `stub:driver:${specifier}`, shortCircuit: true } : next(specifier, context),
    load: (url, context, next) =>
        url.startsWith("stub:driver:")
            ? { format: "module", source: fakes[url.slice("stub:driver:".length)], shortCircuit: true }
            : next(url, context),
});

const page = "app/[locale]/(admin)/admin/delivery/[driverId]/_components";
const { DriverAccountActionDialog } = await load(`${page}/driver-account-action-dialog.tsx`);
const { AvailabilityControl } = await load(`${page}/availability-control.tsx`);
const messages = JSON.parse(fs.readFileSync(new URL("../messages/en.json", import.meta.url)));
const t = messages.Admin.Drivers.Details.Actions;
const tSwitch = messages.Admin.Drivers.Details.Availability;

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
const node = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", addEventListener() {} };
const container = () => Object.assign({ ...node }, { ownerDocument: { ...node, nodeType: 9 } });

const driver = {
    id: "d1", number: 7, name: "Karim", accountStatus: "ACTIVE", suspension: null, canManage: true, activeCount: 0,
    isAvailable: true, availabilityVersion: "2026-06-01T10:00:00.000Z", version: "2026-06-27T12:00:00.000Z",
};
const expected = { version: driver.version, status: "ACTIVE", isSuspended: false };

const realFetch = globalThis.fetch;
let root, client, requests, answer;
beforeEach(() => {
    environmentManager.setIsServer(() => false);
    client = new QueryClient();
    root = createRoot(container());
    requests = [];
    Object.assign(globalThis, { toasts: [], pushed: [], form: undefined, dialog: undefined, tree: undefined });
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
const show = (element) =>
    act(async () =>
        root.render(
            h(QueryClientProvider, { client },
                h(NextIntlClientProvider, { locale: "en", messages, timeZone: "UTC" }, element))),
    );
const refuses = (status, code) => () => Response.json({ error: "No", code }, { status });

const open = (action) =>
    show(h(DriverAccountActionDialog, {
        userId: "a", driver, review: { action, reviewed: driver }, onReview() {}, isOpen: true, setOpen() {},
        onReload: async () => undefined, listHref: "/admin/delivery?page=2",
    }));
const confirm = async (change) => {
    await act(async () => globalThis.form.onConfirm({ expected, ...change }));
    await settle();
};

test("the window uses the drivers' texts and sends one request", async () => {
    answer = () => Response.json({ success: true, data: { id: "d1", accountStatus: "SUSPENDED", version: driver.version } });
    await open("suspend");
    assert.deepEqual([globalThis.form.namespace, globalThis.form.getCode(7)], ["Admin.Drivers.Details.Actions", "DRV-007"]);
    const change = { action: "suspend", reason: "Late", expected };
    await act(async () => {
        globalThis.form.onConfirm(change);
        globalThis.form.onConfirm(change);
    });
    await settle();
    assert.deepEqual(requests, [{ url: "/api/admin/drivers/d1/suspend", body: { reason: "Late", expected } }]);
    assert.deepEqual(globalThis.toasts, [["success", t.success.suspend]]);
    assert.deepEqual(globalThis.pushed, []);
});

test("archiving goes back to the same list", async () => {
    answer = () => Response.json({ success: true, data: { id: "d1", accountStatus: "ARCHIVED", version: driver.version } });
    await open("archive");
    await confirm({ action: "archive" });
    assert.deepEqual(globalThis.pushed, ["/admin/delivery?page=2"]);
});

for (const [status, code, problem] of [
    [409, "DRIVER_HAS_ACTIVE_DELIVERY", "activeOrders"],
    [409, "DRIVER_CHANGED", "stale"],
    [409, "DRIVER_INVALID_TRANSITION", "stale"],
    [409, "DRIVER_NOT_MANAGEABLE", "notManageable"],
    [500, undefined, "failed"],
]) {
    test(`${code ?? status} is explained in the window`, async () => {
        answer = refuses(status, code);
        await open("archive");
        await confirm({ action: "archive" });
        assert.equal(globalThis.form.error, t.errors[problem]);
        assert.equal(globalThis.dialog.open, true);
        assert.deepEqual(globalThis.toasts, []);
    });
}

test("after a lost answer the account is checked before anything is sent again", async () => {
    answer = () => Promise.reject(new TypeError("Offline"));
    await open("suspend");
    await confirm({ action: "suspend", reason: "Late" });
    assert.deepEqual([globalThis.form.needsCheck, globalThis.form.error], [true, t.errors.unknown]);
});

// Runs the control's hooks and keeps what it would draw, without drawing it
const findButton = (element) =>
    Array.isArray(element)
        ? element.map(findButton).find(Boolean)
        : element?.props?.onClick
            ? element
            : element?.props?.children && findButton(element.props.children);
async function showSwitch(onReload) {
    function Probe() {
        globalThis.tree = AvailabilityControl({ userId: "a", driver, onReload });
        return null;
    }
    await show(h(Probe));
}
const press = async (times = 1) => {
    const { onClick } = findButton(globalThis.tree).props;
    await act(async () => {
        for (let i = 0; i < times; i++) onClick();
    });
    await settle();
};
const label = () => findButton(globalThis.tree).props.children;
const saved = () => Response.json({ success: true, data: { id: "d1", isAvailable: false, availability: "UNAVAILABLE", availabilityVersion: driver.version } });

test("two quick presses turn the switch once", async () => {
    answer = saved;
    await showSwitch(async () => driver);
    await press(2);
    assert.deepEqual(requests, [
        { url: "/api/admin/drivers/d1/availability", body: { isAvailable: false, expected: { availabilityVersion: driver.availabilityVersion } } },
    ]);
    assert.deepEqual(globalThis.toasts, [["success", tSwitch.success.off]]);
});

test("after a lost answer the switch waits for a fresh look", async () => {
    answer = () => Promise.reject(new TypeError("Offline"));
    let latest;
    await showSwitch(async () => latest);
    await press();
    assert.equal(label(), tSwitch.check);

    // The check fails too, so nothing can be sent yet
    await press();
    assert.deepEqual([label(), requests.length], [tSwitch.check, 1]);

    latest = driver;
    await press();
    assert.deepEqual([label(), requests.length], [tSwitch.turnOff, 1]);
    answer = saved;
    await press();
    assert.equal(requests.length, 2);
});
