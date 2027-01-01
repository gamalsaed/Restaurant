import { useTranslations } from "next-intl";
import { useId } from "react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ProductExtrasOrder } from "../../menu/_components/product-extras-order";
import type { SectionsCardProps } from "../_types/home-form.types";

export function SectionsCard({ sections, onChange }: SectionsCardProps) {
  const t = useTranslations("Admin.Home.Sections");
  const id = useId();

  return (
    <Card className="gap-4 p-4 md:p-6">
      <div>
        <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <ul className="flex flex-col divide-y">
        {sections.map((section) => (
          <li key={section.name} className="flex min-h-11 items-center justify-between gap-3">
            <Label htmlFor={`${id}-${section.name}`}>{t(`names.${section.name}`)}</Label>
            <Switch
              id={`${id}-${section.name}`}
              checked={section.isVisible}
              onCheckedChange={(isVisible) =>
                onChange(sections.map((old) => (old.name === section.name ? { ...old, isVisible } : old)))
              }
            />
          </li>
        ))}
      </ul>
      <ProductExtrasOrder
        title={t("order")}
        items={sections.map(({ name, isVisible }) => ({
          id: name,
          name: isVisible ? t(`names.${name}`) : t("hidden", { name: t(`names.${name}`) }),
        }))}
        onChange={(names) => onChange(names.flatMap((name) => sections.filter((section) => section.name === name)))}
      />
    </Card>
  );
}
