"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { AdminZone } from "@/features/admin-settings/_types/admin-settings.types";

export function ZoneEditor({ zones, currency }: { zones: AdminZone[]; currency: string }) {
  const t = useTranslations("Admin.Tools");
  return (
    <details className="mt-5 rounded-xl border bg-card p-5">
      <summary className="cursor-pointer font-bold">{t("zones")}</summary>
      <p className="my-3 text-sm">{t("zonesHint")}</p>
      {!zones.length && <p>{t("noZones")}</p>}
      {zones.map(zone => (
        <ZoneForm key={zone.id + zone.expectedVersion} zone={zone} currency={currency} />
      ))}
    </details>
  );
}

function ZoneForm({ zone, currency }: { zone: AdminZone; currency: string }) {
  const t = useTranslations("Admin.Tools");
  const router = useRouter();
  const [result, setResult] = useState<"saved" | "changed" | "saveError" | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || refreshing || !window.confirm(t("zoneConfirm"))) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setResult(null);
    try {
      const response = await fetch("/api/admin/settings/zones", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boundary: data.get("boundary") === zone.boundary ? undefined : JSON.parse(String(data.get("boundary"))),
          id: zone.id, expectedVersion: zone.expectedVersion,
          nameAr: data.get("nameAr"), nameEn: data.get("nameEn"),
          deliveryFee: data.get("deliveryFee"), isActive: data.has("isActive"),
        }),
      });
      setResult(response.ok ? "saved" : response.status === 409 ? "changed" : "saveError");
      if (response.ok) refresh(() => router.refresh());
    } catch {
      setResult("saveError");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="border-t py-4">
      <fieldset disabled={saving || refreshing} className="flex flex-wrap items-end gap-3">
        <legend className="mb-2 font-bold">{zone.nameAr}</legend>
        {(["nameAr", "nameEn", "deliveryFee"] as const).map(field => (
          <label key={field} className="flex min-w-0 flex-1 basis-44 flex-col gap-1">
            {t(field)} {field === "deliveryFee" && currency}
            <input className="rounded-md border p-2" name={field} required={field !== "nameEn"}
              maxLength={field === "deliveryFee" ? 13 : 100} defaultValue={zone[field] ?? ""}
              inputMode={field === "deliveryFee" ? "decimal" : "text"} dir={field === "nameAr" ? "rtl" : "ltr"} />
          </label>
        ))}
        <label className="grid w-full gap-1">{t("boundary")}
          <textarea dir="ltr" className="rounded-md border p-2 font-mono text-xs" name="boundary" defaultValue={zone.boundary} rows={3} />
        </label>
        <label className="flex items-center gap-2 py-2">
          <input type="checkbox" name="isActive" defaultChecked={zone.isActive} />
          {t("active")}
        </label>
        <Button type="submit">{t("save")}</Button>
      </fieldset>
      {!zone.hasBoundary && <p>{t("noBoundary")}</p>}
      {result && <p role="status">{t(result)}</p>}
    </form>
  );
}
