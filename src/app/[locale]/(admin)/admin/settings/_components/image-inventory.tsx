"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

type Inventory = { inspected: number; candidates: string[]; next: number | null };

export function ImageInventory() {
  const t = useTranslations("Admin.Tools");
  return (
    <details className="mt-5 rounded-xl border bg-card p-5">
      <summary className="cursor-pointer font-bold">{t("inventory")}</summary>
      <p className="my-3 text-sm">{t("inventoryHint")}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Folder folder="products" />
        <Folder folder="home" />
      </div>
    </details>
  );
}

function Folder({ folder }: { folder: "products" | "home" }) {
  const t = useTranslations("Admin.Tools");
  const inventory = useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: async (offset: number): Promise<Inventory> => {
      const response = await fetch("/api/admin/settings/images?folder=" + folder + "&offset=" + offset);
      if (!response.ok) throw new Error("Inventory unavailable");
      return response.json();
    },
  });
  const page = inventory.data;
  const next = page?.next;
  return (
    <div className="min-w-0">
      <Button variant="outline" disabled={inventory.isPending} onClick={() => inventory.mutate(0)}>
        {t(folder)}
      </Button>
      {inventory.isError && <p role="alert">{t("inventoryError")}</p>}
      {page && (
        <>
          <p role="status">{t("review", { count: page.candidates.length, inspected: page.inspected })}</p>
          <ul className="max-h-56 overflow-y-auto">
            {page.candidates.map(url => (
              <li key={url}><a className="text-sm wrap-anywhere underline" href={url} target="_blank" rel="noreferrer">
                {url.split("/").pop()}
              </a></li>
            ))}
          </ul>
          {next != null && (
            <Button onClick={() => inventory.mutate(next)}>{t("next")}</Button>
          )}
        </>
      )}
    </div>
  );
}
