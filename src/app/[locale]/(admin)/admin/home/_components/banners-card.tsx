import { Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { maxBanners, maxHomeText } from "@/shared/_schemas/home-content.schema";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { ProductExtrasOrder } from "../../menu/_components/product-extras-order";
import type { BannerFieldsProps, BannersCardProps } from "../_types/home-form.types";
import { emptyImage, newBanner } from "../_utils/home-form.utils";
import { ImageField } from "./image-field";
import { LocalizedField } from "./localized-field";
import { TargetSelect } from "./target-select";

export function BannersCard({ banners, photos, targets, errors, onChange, onListChange }: BannersCardProps) {
  const t = useTranslations("Admin.Home.Banners");
  const locale = useLocale() === "en" ? "en" : "ar";

  return (
    <Card className="gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("hint", { max: maxBanners })}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={banners.length >= maxBanners}
          onClick={() => onListChange([...banners, newBanner()])}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>

      {banners.length > 1 && (
        <ProductExtrasOrder
          title={t("order")}
          items={banners.map(({ id, title }, index) => ({
            id,
            name: title[locale] || t("name", { number: index + 1 }),
          }))}
          onChange={(ids) => onListChange(ids.flatMap((id) => banners.filter((banner) => banner.id === id)))}
        />
      )}
      {banners.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {banners.map((banner, index) => (
            <BannerFields
              key={banner.id}
              banner={banner}
              index={index}
              photo={photos[banner.id]}
              targets={targets}
              errors={errors}
              onChange={onChange}
              onRemove={() => onListChange(banners.filter(({ id }) => id !== banner.id))}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function BannerFields({ banner, photo, index, targets, errors, onChange, onRemove }: BannerFieldsProps) {
  const t = useTranslations("Admin.Home.Banners");
  const id = useId();
  const path = `banners.${index}`;

  return (
    <section aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={`${id}-title`} className="font-bold">
          {t("name", { number: index + 1 })}
        </h3>
        <ConfirmDialog
          title={t("removeTitle")}
          text={t("removeText")}
          confirm={t("remove")}
          cancel={t("keep")}
          onConfirm={onRemove}
          trigger={
            <Button type="button" variant="outline">
              <Trash2 aria-hidden="true" />
              {t("remove")}
            </Button>
          }
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`${id}-active`}>{t("active")}</Label>
        <Switch
          id={`${id}-active`}
          checked={banner.isActive}
          onCheckedChange={(isActive) => onChange({ ...banner, isActive }, photo)}
        />
      </div>
      <LocalizedField
        path={`${path}.title`}
        label={t("bannerTitle")}
        value={banner.title}
        maxLength={maxHomeText.bannerTitle}
        errors={errors}
        onChange={(title) => onChange({ ...banner, title }, photo)}
      />
      <LocalizedField
        path={`${path}.text`}
        label={t("text")}
        hint={t("textHint")}
        value={banner.text}
        maxLength={maxHomeText.bannerText}
        errors={errors}
        onChange={(text) => onChange({ ...banner, text }, photo)}
      />
      <TargetSelect
        label={t("target")}
        target={banner.target}
        targets={targets}
        missingHint={t("missing")}
        onChange={(target) => onChange({ ...banner, target }, photo)}
      />
      <ImageField
        path={`${path}.image`}
        image={banner.image}
        photo={photo}
        errors={errors}
        // A banner always needs a picture, so removing it only empties the address
        onChange={(image, next) => onChange({ ...banner, image: image ?? { ...emptyImage, alt: banner.image.alt } }, next)}
      />
    </section>
  );
}
