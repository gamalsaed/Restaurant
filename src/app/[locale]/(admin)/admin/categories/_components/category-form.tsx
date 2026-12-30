import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildCategorySchema,
  type CategoryData,
  type CategoryInput,
} from "@/shared/_schemas/admin-categories.schema";
import type { AdminCategory } from "@/shared/_types/admin-categories.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";

type CategoryFormProps = {
  // The saved values to start with. The form is empty without it
  category?: AdminCategory;
  onSave: (data: CategoryData) => void;
  isSaving: boolean;
  error: string | null;
};

const fields = ["nameAr", "nameEn"] as const;

export function CategoryForm({ category, onSave, isSaving, error }: CategoryFormProps) {
  const t = useTranslations("Admin.Categories.Form");
  const formId = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryInput, unknown, CategoryData>({
    resolver: zodResolver(
      buildCategorySchema({
        nameArRequired: t("nameArRequired"),
        tooLong: (max) => t("tooLong", { max }),
        invalidText: t("invalidText"),
      }),
    ),
    defaultValues: {
      nameAr: category?.nameAr ?? "",
      nameEn: category?.nameEn ?? "",
    },
  });

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSave)}>
      {fields.map((name) => {
        const id = `${formId}-${name}`;
        return (
          <div key={name} className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{t(name)}</Label>
            <Input
              id={id}
              {...register(name)}
              autoComplete="off"
              isError={!!errors[name]}
              aria-describedby={errors[name] ? `${id}-error` : undefined}
              placeholder={t(`${name}Placeholder`)}
            />
            <ErrorField id={`${id}-error`} error={errors[name]} />
          </div>
        );
      })}

      <ErrorBox error={error} />
      {/* It grows to two lines when the admin makes the text bigger */}
      <Button
        type="submit"
        loading={isSaving}
        // Keeps the keyboard focus here, to try again if saving fails
        focusableWhenDisabled
        className="h-auto min-h-11 max-w-full self-start py-2 whitespace-normal"
      >
        {!isSaving && <Check aria-hidden="true" />}
        {t("save")}
      </Button>
    </form>
  );
}
