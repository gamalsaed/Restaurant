import assert from "node:assert/strict";
import { after, test } from "node:test";
import { NextRequest } from "next/server.js";
import { addOrder, prisma, signUp } from "./helpers.mjs";
import { load, requestHeaders, stop } from "./setup.mjs";

const lists = await load("app/api/admin/reports/lists/route.ts");
const images = await load("app/api/admin/settings/images/route.ts");
after(() => stop(prisma));

async function read(route, query, headers) {
    const request = new NextRequest("http://localhost:3000/api/admin/" + query, { headers });
    const response = await requestHeaders.run(request.headers, () => route.GET(request));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return response;
}

test("exports require both list access and reports.export", async () => {
    for (const kind of ["orders", "customers"]) {
        const path = "reports/lists?locale=en&kind=" + kind;
        assert.equal((await read(lists, path, {})).status, 401);
        for (const role of ["cashier", "accountant", "user", "driver"]) {
            const { bearer } = await signUp({ role });
            assert.equal((await read(lists, path, bearer)).status, 403);
        }
    }
});

test("order CSV preserves filters across pages and escapes formulas", async () => {
    const admin = await signUp({ role: "admin" });
    const customer = await signUp();
    await addOrder(customer.id, { customerName: "=SUM(1,2)" });
    await addOrder(customer.id, { customerName: "Second match" });
    await addOrder(customer.id, { customerName: "Not included", status: "CANCELLED" });
    for (const headers of [admin.cookie, admin.bearer]) {
        const response = await read(lists, "reports/lists?kind=orders&locale=ar&status=PENDING&page=2&limit=1", headers);
        assert.equal(response.status, 200);
        const csv = await response.text();
        assert.ok(csv.includes("'=SUM(1,2)"));
        assert.ok(csv.includes("Second match"));
        assert.ok(!csv.includes("Not included"));
        assert.ok(!csv.includes("01000000000"));
    }
});

test("inventory checks permissions and folders before storage access", async () => {
    const manager = await signUp({ role: "menu_manager" });
    const owner = await signUp({ role: "admin" });
    assert.equal((await read(images, "settings/images?folder=home", manager.cookie)).status, 403);
    assert.equal((await read(images, "settings/images?folder=other", owner.bearer)).status, 400);
});

test("image review lists app files only and never deletes them", async t => {
    const owner = await signUp({ role: "admin" });
    const folder = "https://storage.example.test";
    process.env.NEXT_PUBLIC_SUPABASE_URL = folder;
    process.env.SUPABASE_SECRET_KEY = "test-only";
    const name = "11111111-2222-3333-4444-555555555555.webp";
    const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url.origin, folder);
        assert.equal(options.method, "POST");
        assert.equal(url.pathname, "/storage/v1/object/list/images");
        return Response.json([{ id: "1", name }, { id: "2", name: "unrelated.png" }]);
    });
    const answer = await read(images, "settings/images?folder=products", owner.bearer);
    assert.equal(answer.status, 200);
    assert.deepEqual((await answer.json()).candidates, [folder + "/storage/v1/object/public/images/products/" + name]);
    assert.equal(fetch.mock.callCount(), 1);
});
