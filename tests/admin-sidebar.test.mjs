import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";

const { isActiveRoute } = await load("app/[locale]/(admin)/_utils/sidebar.utils.ts");
const { sidebarNavigation } = await load("app/[locale]/(admin)/_constants/sidebar-navigation.ts");
const { can } = await load("lib/permissions.ts");

after(() => stop({ $disconnect() {} }));

test("the overview is a page of its own, and the board keeps its address and gets its name", () => {
    assert.deepEqual(sidebarNavigation.slice(0, 2).map(({ href, label }) => [href, label]), [
        ["/admin/overview", "overview"],
        ["/admin", "board"],
    ]);
});

const active = (pathname) =>
    sidebarNavigation.filter(({ href }) => isActiveRoute(pathname, href)).map(({ href }) => href);

test("each role sees only its own links", () => {
    const links = (role) => sidebarNavigation.filter(({ needs }) => can(role, ...needs)).map(({ label }) => label);
    const all = sidebarNavigation.map(({ label }) => label);
    assert.deepEqual(links("admin"), all);
    assert.deepEqual(links("manager"), all.filter((label) => label !== "staff" && label !== "activity"));
    assert.deepEqual(links("cashier"), ["board", "orders", "notifications"]);
    assert.deepEqual(links("menu_manager"), ["menu", "categories", "notifications"]);
    assert.deepEqual(links("accountant"), ["overview", "reports"]);
    for (const role of ["user", "driver", undefined]) assert.deepEqual(links(role), []);
});

test("only one sidebar link is active, also on nested pages", () => {
    assert.deepEqual(active("/admin"), ["/admin"]);
    assert.deepEqual(active("/admin/overview"), ["/admin/overview"]);
    for (const path of ["/admin/orders", "/admin/orders/123", "/admin/orders/123/edit"]) {
        assert.deepEqual(active(path), ["/admin/orders"]);
    }
    assert.deepEqual(active("/admin/orders-archive"), []);
});
