"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { supportedWeights } from "@/app/[locale]/(customer)/products/_utils/product.utils";
import type { manualMenu } from "@/shared/_services/manual-order.service";

type Products = Awaited<ReturnType<typeof manualMenu>>;
type Buyer = { kind: "guest" | "registered"; id: string; name: string };
type Review = {
  expectedSubtotal: string;
  expectedLineTotals: string[];
  expectedDiscount: string;
  expectedDeliveryFee: string;
  total: string;
};

export function ManualForm({ products, lookup, currency }: {
  products: Products; lookup: boolean; currency: string;
}) {
  const t = useTranslations("Admin.Orders.Manual");
  const errors = useTranslations("CheckoutPage.placeError.messages");
  const ar = useLocale() === "ar";
  const name = (item: { nameAr: string; nameEn: string | null }) =>
    ar ? item.nameAr : item.nameEn || item.nameAr;
  const [rows, setRows] = useState([{ key: "first", slug: "" }]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [buyer, setBuyer] = useState<Buyer>();
  const [review, setReview] = useState<Review>();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ id: string; number: number }>();
  function reset() {
    setReview(undefined);
    setError("");
    setKey("");
  }
  async function send(form: HTMLFormElement, search = false) {
    const fields = new FormData(form);
    const read = (field: string) => String(fields.get(field) ?? "").trim();
    const phoneNumber = read("phone");
    const submissionKey = key || crypto.randomUUID();
    setKey(submissionKey);
    const body = search ? { action: "lookup", phoneNumber } : {
      action: review ? "place" : "preview", submissionKey, source: read("source"),
      buyer: buyer?.kind === "registered" ? { kind: buyer.kind, id: buyer.id, phoneNumber }
        : { kind: "guest", name: buyer?.name ?? read("name"), phoneNumber, id: buyer?.id },
      destination: {
        formattedAddress: read("address"), latitude: Number(read("latitude")), longitude: Number(read("longitude")),
      },
      input: {
        buildingNumber: read("building"), deliveryNotes: read("notes"),
        items: rows.map(({ key, slug }) => ({
          productSlug: slug, quantity: Number(read(key + "qty")), variantId: read(key + "variant") || null,
          weightGrams: Number(read(key + "weight")) || null, extraSlugs: fields.getAll(key + "extra"),
          customerNotes: read(key + "notes"),
        })),
      },
      couponCode: read("coupon") || undefined,
      expectedSubtotal: review?.expectedSubtotal, expectedLineTotals: review?.expectedLineTotals,
      expectedDiscount: review?.expectedDiscount, expectedDeliveryFee: review?.expectedDeliveryFee,
    };
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/orders/manual", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        setReview(undefined);
        const code = result.code as Parameters<typeof errors>[0];
        const item = products.find(product => product.slug === rows[result.itemIndex]?.slug);
        setError(typeof code === "string" && /^[A-Z_]+$/.test(code) && errors.has(code)
          ? errors(code, { price: Number(result.minimumOrderAmount ?? 0), item: item ? name(item) : t("product") })
          : t("error"));
      } else if (search) {
        reset();
        setBuyer(undefined);
        setBuyers(result.data);
        if (!result.data.length) setError(t("empty"));
      } else if (review) setSaved(result.data);
      else setReview(result.data);
    } catch {
      setError(t("error"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-5">
      <Link className="underline" href="/admin/orders">{t("back")}</Link>
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {saved ? <Link className="underline" href={`/admin/orders/${saved.id}`}>{t("placed")} #{saved.number}</Link> :
      <form onChange={reset} onSubmit={e => { e.preventDefault(); void send(e.currentTarget); }}>
        <fieldset disabled={busy} className="space-y-4 text-sm [&_label]:grid [&_label]:gap-1 [&_select]:min-w-0 [&_select]:rounded-md [&_select]:border [&_select]:bg-background [&_select]:p-2 [&_input]:min-w-0 [&_input]:rounded-md [&_input]:border [&_input]:p-2">
          <p>{t("hint")}</p>
          <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
            <label>{t("source")}<select name="source">
              {(["PHONE","WHATSAPP","IN_STORE"] as const).map(s => <option key={s} value={s}>{t(s)}</option>)}
            </select></label>
            <label>{t("phone")}<input name="phone" type="tel" dir="ltr" required pattern="01[0125][0-9]{8}"
              onChange={() => { setBuyers([]); setBuyer(undefined); }} /></label>
            {lookup && <Button type="button" variant="outline" onClick={e => {
              const form = e.currentTarget.form!;
              if ((form.elements.namedItem("phone") as HTMLInputElement).reportValidity()) void send(form, true);
            }}>{t("lookup")}</Button>}
            {!!buyers.length && <label>{t("choose")}<select value={buyer ? buyers.indexOf(buyer) : -1}
              onChange={e => setBuyer(buyers[Number(e.target.value)])}>
              <option value="-1">{t("newGuest")}</option>
              {buyers.map((b,i) => <option key={b.kind+b.id} value={i}>{b.name} · {t(b.kind)}</option>)}
            </select></label>}
            {!buyer && <label>{t("name")}<input name="name" required minLength={3} maxLength={100} /></label>}
            <label>{t("address")}<input name="address" required maxLength={500} /></label>
            <label>{t("building")}<input name="building" required maxLength={200} /></label>
            {(["latitude","longitude"] as const).map(k => <label key={k}>{t(k)}<input name={k} type="number" dir="ltr" step="any" required /></label>)}
            <label>{t("notes")}<input name="notes" maxLength={300} /></label>
          </div>
          {rows.map(({ key, slug }, index) => {
            const product = products.find(p => p.slug === slug);
            return <div key={key} className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
              <label>{t("product")}<select required value={slug} onChange={e => setRows(rows.map(r => r.key === key ? {key,slug:e.target.value} : r))}>
                <option value="">{t("select")}</option>
                {products.map(p => <option key={p.slug} value={p.slug}>{name(p)}</option>)}
              </select></label>
              <label>{t("qty")}<input name={key+"qty"} type="number" min="1" max="100" required defaultValue="1" /></label>
              {product?.pricingType === "VARIANT" && <label key={slug}>{t("variant")}<select name={key+"variant"} required>
                {product.variants.map(v => <option value={v.id} key={v.id}>{name(v)}</option>)}
              </select></label>}
              {product?.pricingType === "WEIGHT" && <label>{t("weight")}<select name={key+"weight"}>
                {supportedWeights.map(w => <option key={w}>{w}</option>)}
              </select></label>}
              {product?.extras.map(x => <label className="grid-cols-[auto_1fr]" key={slug+x.slug}>
                <input type="checkbox" name={key+"extra"} value={x.slug} />{name(x)}
              </label>)}
              <label>{t("itemNotes")}<input name={key+"notes"} maxLength={500} /></label>
              {rows.length > 1 && <Button type="button" variant="outline" onClick={() => {
                reset(); setRows(rows.filter(r => r.key !== key));
              }}>{t("remove")}</Button>}
              {review && <strong>{review.expectedLineTotals[index]} {currency}</strong>}
            </div>;
          })}
          <Button type="button" variant="outline" disabled={rows.length >= 50} onClick={() => {
            reset(); setRows([...rows, {key:crypto.randomUUID(),slug:""}]);
          }}>{t("add")}</Button>
          <label>{t("coupon")}<input name="coupon" /></label>
          {review && <div className="rounded-xl border p-4">
            <p>{t("subtotal")} {review.expectedSubtotal} · {t("discount")} {review.expectedDiscount} · {t("delivery")} {review.expectedDeliveryFee}</p>
            <strong>{t("total")} {review.total} {currency}</strong>
          </div>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button type="submit">{t(review ? "confirm" : "review")}</Button>
        </fieldset>
      </form>}
    </main>
  );
}
