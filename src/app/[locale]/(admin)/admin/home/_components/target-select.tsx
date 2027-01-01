import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getTargetHref } from "@/shared/_utils/home-content.utils";
import type { TargetSelectProps } from "../_types/home-form.types";
import { fromTargetValue, toTargetValue } from "../_utils/home-form.utils";

export function TargetSelect({ label, target, targets, missingHint, onChange }: TargetSelectProps) {
  const t = useTranslations("Admin.Home.Target");
  const isEnglish = useLocale() === "en";
  const id = useId();
  const value = toTargetValue(target);
  const isMissing = !getTargetHref(target, targets);

  const toItems = (type: "CATEGORY" | "PRODUCT", list: typeof targets.products) =>
    list.map(({ slug, nameAr, nameEn }) => ({
      value: toTargetValue({ type, slug }),
      label: (isEnglish && nameEn) || nameAr,
    }));
  const groups = [
    // What was chosen stays in the list, or the field would look empty
    ...(isMissing ? [{ name: "missing" as const, items: [{ value, label: t("missingItem") }] }] : []),
    { name: "menu" as const, items: [{ value: "MENU", label: t("fullMenu") }] },
    { name: "categories" as const, items: toItems("CATEGORY", targets.categories) },
    { name: "products" as const, items: toItems("PRODUCT", targets.products) },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select
        items={groups.flatMap(({ items }) => items)}
        value={value}
        onValueChange={(next) => next && onChange(fromTargetValue(next))}
      >
        <SelectTrigger id={id} className="w-full" aria-describedby={isMissing ? `${id}-missing` : undefined}>
          <SelectValue dir="auto" className="block! flex-initial truncate" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {groups.map(
            ({ name, items }) =>
              items.length > 0 && (
                <SelectGroup key={name}>
                  <SelectLabel>{t(`groups.${name}`)}</SelectLabel>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ),
          )}
        </SelectContent>
      </Select>
      {isMissing && (
        <p id={`${id}-missing`} role="status" className="text-xs font-bold text-destructive">
          {missingHint}
        </p>
      )}
    </div>
  );
}
