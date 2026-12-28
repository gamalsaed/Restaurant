import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";

const { isActiveRoute } = await load("app/[locale]/(admin)/_utils/sidebar.utils.ts");
const { sidebarNavigation } = await load("app/[locale]/(admin)/_constants/sidebar-navigation.ts");

after(() => stop({ $disconnect() {} }));

const active = (pathname) =>
    sidebarNavigation.filter(({ href }) => isActiveRoute(pathname, href)).map(({ href }) => href);

test("only one sidebar link is active, also on nested pages", () => {
    assert.deepEqual(active("/admin"), ["/admin"]);
    for (const path of ["/admin/orders", "/admin/orders/123", "/admin/orders/123/edit"]) {
        assert.deepEqual(active(path), ["/admin/orders"]);
    }
    assert.deepEqual(active("/admin/orders-archive"), []);
});
