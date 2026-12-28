import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, stop } from "./setup.mjs";

const { canUseLocation, fillFromPlace, getAddressFormValues, isSamePlace, returnPaths } =
    await load("shared/_utils/address-editor.utils.ts");

after(() => stop({ $disconnect() {} }));

test("the form starts empty for a new address and with the saved values for an edit", () => {
    const empty = getAddressFormValues();
    assert.equal(empty.latitude, undefined);
    assert.equal(empty.label, "");

    const saved = {
        label: "Home", formattedAddress: "12 Test Street", latitude: 31.2, longitude: 29.9,
        buildingNumber: "12", floor: null, apartment: "5", landmark: null, deliveryNotes: "Call",
    };
    const values = getAddressFormValues({ id: "a", deliveryFee: 20, ...saved });
    assert.deepEqual(values, { ...saved, floor: "", landmark: "" });
});

test("a new place never replaces what the customer typed", () => {
    assert.equal(fillFromPlace("", "", "12"), "12");
    assert.equal(fillFromPlace("12", "12", "40"), "40");
    // The old number must not stay when the new place has none
    assert.equal(fillFromPlace("12", "12", ""), "");
    assert.equal(fillFromPlace("7B", "12", "40"), "7B");
    // A saved building number, before any place filled one in
    assert.equal(fillFromPlace("7B", "", "40"), "7B");
});

test("the saved place is recognised, so it isn't looked up again", () => {
    const place = { latitude: 31.2, longitude: 29.9 };
    assert.equal(isSamePlace(place, { ...place }), true);
    assert.equal(isSamePlace(place, { ...place, longitude: 29.900001 }), false);
});

test("checkout needs delivery, the account page doesn't", () => {
    for (const status of ["outside", "ambiguous", "unconfigured", "error"]) {
        assert.equal(canUseLocation(status, "checkout"), false);
        assert.equal(canUseLocation(status, "account"), true);
    }
    for (const source of ["checkout", "account"]) {
        assert.equal(canUseLocation("available", source), true);
        assert.equal(canUseLocation("loading", source), false);
        assert.equal(canUseLocation("idle", source), false);
    }
});

test("each page returns to a fixed internal page", () => {
    assert.deepEqual(returnPaths, { account: "/account/addresses", checkout: "/checkout" });
});
