import assert from "node:assert/strict";
import { after, test } from "node:test";
import { NextRequest } from "next/server.js";
import { prisma, signUp } from "./helpers.mjs";
import { load, stop } from "./setup.mjs";

const { default: proxy } = await load("proxy.ts");

after(() => stop(prisma));

// Where the proxy sends this page, or null when it lets it through
async function open(path, user) {
    const response = await proxy(new NextRequest(`http://localhost:3000${path}`, { headers: user?.cookie }));
    const location = response.headers.get("location");
    return location && new URL(location, "http://localhost:3000").pathname;
}

const customerPages = ["", "/menu", "/cart", "/checkout", "/contact", "/products/any", "/account", "/account/orders/5", "/orders/any/tracking", "/administrator"];
const guestPages = ["/sign-in", "/sign-up", "/forget-password"];

test("an admin goes to the admin panel from every customer and guest page, in the same language", async () => {
    const admin = await signUp({ role: "admin" });
    for (const locale of ["ar", "en"]) {
        for (const page of [...customerPages, ...guestPages]) {
            assert.equal(await open(`/${locale}${page}`, admin), `/${locale}/admin`, page);
        }
    }
});

test("each staff role goes to its own first page", async () => {
    const homes = { manager: "/admin", cashier: "/admin", menu_manager: "/admin/menu", accountant: "/admin/overview" };
    for (const [role, home] of Object.entries(homes)) {
        const user = await signUp({ role });
        for (const page of ["", "/menu", "/sign-in", "/driver"]) assert.equal(await open(`/en${page}`, user), `/en${home}`, role);
        assert.equal(await open("/en/not-allowed", user), null);
    }
});

test("an admin still opens the admin pages and the pages everyone needs", async () => {
    const admin = await signUp({ role: "admin" });
    for (const page of ["/admin", "/admin/orders/any", "/not-allowed", "/session-expired", "/reset-password", "/offline"]) {
        assert.equal(await open(`/ar${page}`, admin), null, page);
    }
});

test("a URL without a language gets the language first", async () => {
    const admin = await signUp({ role: "admin" });
    assert.equal(await open("/", admin), "/ar");
    assert.equal(await open("/menu", admin), "/ar/menu");
});

test("a driver goes to the driver pages from every customer and guest page, in the same language", async () => {
    const driver = await signUp({ role: "driver" });
    for (const locale of ["ar", "en"]) {
        for (const page of [...customerPages, ...guestPages, "/drivers"]) {
            assert.equal(await open(`/${locale}${page}`, driver), `/${locale}/driver`, page);
        }
    }
    // The admin pages check the role themselves
    for (const page of ["/driver", "/driver/orders/any", "/driver/account", "/admin", "/not-allowed", "/session-expired", "/reset-password", "/offline"]) {
        assert.equal(await open(`/ar${page}`, driver), null, page);
    }
});

test("the driver pages aren't an admin's, and check everyone else themselves", async () => {
    assert.equal(await open("/en/driver", await signUp({ role: "admin" })), "/en/admin");
    assert.equal(await open("/en/driver", await signUp()), null);
    assert.equal(await open("/en/driver"), null);
});

test("customers and guests see what they saw before", async () => {
    const user = await signUp();
    for (const page of customerPages) assert.equal(await open(`/en${page}`, user), null, page);
    for (const page of guestPages) assert.equal(await open(`/en${page}`, user), "/en", page);
    for (const page of [...customerPages, ...guestPages]) assert.equal(await open(`/en${page}`), null, page);
});

test("an old cookie doesn't count", async () => {
    const admin = await signUp({ role: "admin" });
    await prisma.session.deleteMany({ where: { userId: admin.id } });
    for (const page of ["", "/sign-in"]) assert.equal(await open(`/en${page}`, admin), null, page);
});
