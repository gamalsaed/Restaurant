import { Pencil, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { maxHomeText } from "@/shared/_schemas/home-content.schema";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import type { HeroCardProps } from "../_types/home-form.types";
import { newHero } from "../_utils/home-form.utils";
import { ImageField } from "./image-field";
import { LocalizedField } from "./localized-field";
import { TargetSelect } from "./target-select";

const texts = ["eyebrow", "title", "description"] as const;

export function HeroCard({ hero, photo, defaults, targets, errors, onChange }: HeroCardProps) {
  const t = useTranslations("Admin.Home.Hero");

  if (!hero) {
    return (
      <Card className="items-start gap-4 p-4 md:p-6">
        <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("builtIn")}</p>
        <Button type="button" variant="outline" onClick={() => onChange(newHero(defaults))}>
          <Pencil aria-hidden="true" />
          {t("edit")}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
        <ConfirmDialog
          title={t("resetTitle")}
          text={t("resetText")}
          confirm={t("reset")}
          cancel={t("keep")}
          onConfirm={() => onChange(null)}
          trigger={
            <Button type="button" variant="outline">
              <RotateCcw aria-hidden="true" />
              {t("reset")}
            </Button>
          }
        />
      </div>
      {texts.map((name) => (
        <LocalizedField
          key={name}
          path={`hero.${name}`}
          label={t(name)}
          hint={name === "title" ? t("titleHint") : undefined}
          value={hero[name]}
          maxLength={maxHomeText[name]}
          isMultiline={name === "title"}
          errors={errors}
          onChange={(value) => onChange({ ...hero, [name]: value }, photo)}
        />
      ))}
      <TargetSelect
        label={t("target")}
        target={hero.target}
        targets={targets}
        missingHint={t("missing")}
        onChange={(target) => onChange({ ...hero, target }, photo)}
      />
      <ImageField
        path="hero.image"
        image={hero.image}
        photo={photo}
        hint={hero.image ? undefined : t("builtInImage")}
        errors={errors}
        onChange={(image, next) => onChange({ ...hero, image }, next)}
      />
    </Card>
  );
}
