import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";
import { maxHomeText } from "@/shared/_schemas/home-content.schema";
import { homePhotoSize } from "@/shared/_utils/product-image.utils";
import { ProductImage } from "../../menu/_components/product-image";
import type { ImageFieldProps } from "../_types/home-form.types";
import { emptyImage } from "../_utils/home-form.utils";
import { LocalizedField } from "./localized-field";

export function ImageField({ path, image, photo, hint, errors, onChange }: ImageFieldProps) {
  const t = useTranslations("Admin.Home");
  const error = errors[`${path}.url`];

  // Getting a picture ready takes a moment. What is typed meanwhile must stay, so it goes into the newest copy
  const changePhoto = useRef<(photo?: Blob) => void>(undefined);
  useLayoutEffect(() => {
    // Without the new picture, the saved one is back
    changePhoto.current = (next) => onChange(next || image?.url ? (image ?? emptyImage) : null, next);
    return () => {
      changePhoto.current = undefined;
    };
  }, [image, onChange]);

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-bold">{t("image")}</h4>
      <ProductImage
        url={image?.url ?? null}
        photo={photo}
        size={homePhotoSize}
        offHint={t("uploadsOff")}
        onPhotoChange={(next) => changePhoto.current?.(next)}
        onRemove={() => onChange(null)}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        // It takes the focus itself, there is no field to mark
        <p data-image-error tabIndex={-1} role="alert" className="text-xs font-bold text-destructive">
          {t(`validation.${error}`)}
        </p>
      )}
      {image && (
        <LocalizedField
          path={`${path}.alt`}
          label={t("alt")}
          hint={t("altHint")}
          value={image.alt}
          maxLength={maxHomeText.alt}
          errors={errors}
          onChange={(alt) => onChange({ ...image, alt }, photo)}
        />
      )}
    </div>
  );
}
