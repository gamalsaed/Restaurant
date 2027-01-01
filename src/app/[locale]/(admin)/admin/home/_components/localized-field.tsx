import { useTranslations } from "next-intl";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LocalizedFieldProps } from "../_types/home-form.types";

const languages = [
  { locale: "ar", dir: "rtl" },
  { locale: "en", dir: "ltr" },
] as const;

export function LocalizedField({
  path,
  label,
  value,
  maxLength,
  isMultiline,
  hint,
  errors,
  onChange,
}: LocalizedFieldProps) {
  const t = useTranslations("Admin.Home");
  const id = useId();
  const Field = isMultiline ? Textarea : Input;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid gap-3 sm:grid-cols-2">
        {languages.map(({ locale, dir }) => {
          const error = errors[`${path}.${locale}`];
          const described = [hint && `${id}-hint`, error && `${id}-${locale}-error`].filter(Boolean).join(" ");
          return (
            <div key={locale} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-${locale}`}>{t(`languages.${locale}`, { label })}</Label>
              <Field
                id={`${id}-${locale}`}
                value={value[locale]}
                onChange={(event: { target: { value: string } }) =>
                  onChange({ ...value, [locale]: event.target.value })
                }
                maxLength={maxLength}
                autoComplete="off"
                dir={dir}
                lang={locale}
                aria-required="true"
                isError={!!error}
                aria-describedby={described || undefined}
              />
              {error && (
                <p id={`${id}-${locale}-error`} role="alert" className="text-xs font-bold text-destructive">
                  {t(`validation.${error}`)}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
