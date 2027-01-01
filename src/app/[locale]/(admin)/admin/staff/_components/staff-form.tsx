import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { rolePermissions, type StaffRole, staffRoles } from "@/lib/permissions";
import type { StaffMember } from "@/shared/_types/admin-staff.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import type { StaffSave } from "../_hooks/use-staff";
import {
  buildStaffFormSchema,
  getChangedFields,
  getStaffFormValues,
  type StaffFormValues,
} from "../_utils/staff-form.utils";

type StaffFormProps = {
  opened?: StaffMember;
  // Nobody changes their own role
  isOwnAccount: boolean;
  isSaving: boolean;
  // Already translated
  error: string | null;
  onSave: (save: StaffSave) => void;
  onCancel: () => void;
};

const fields = [
  { name: "name", type: "text", dir: "auto" },
  { name: "email", type: "email", dir: "ltr" },
  { name: "phoneNumber", type: "tel", dir: "ltr" },
] as const;

export function StaffForm({ opened, isOwnAccount, isSaving, error, onSave, onCancel }: StaffFormProps) {
  const t = useTranslations("Admin.Staff");
  const id = useId();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(
      buildStaffFormSchema(
        {
          name: t("validation.name"),
          email: t("validation.email"),
          phoneNumber: t("validation.phoneNumber"),
          role: t("validation.role"),
        },
        opened,
      ),
    ),
    defaultValues: getStaffFormValues(opened),
  });
  const values = useWatch({ control }) as StaffFormValues;
  const hasChanges = getChangedFields(values, opened).length > 0;
  const roles = staffRoles.map((role) => ({ value: role, label: t(`roles.${role}`) }));

  function save(values: StaffFormValues) {
    // The form was checked, so a role was chosen
    const data = { ...values, role: values.role as StaffRole };
    if (!opened) return onSave({ data });
    const changed = getChangedFields(values, opened);
    onSave({
      opened,
      data: {
        ...(changed.includes("name") && { name: data.name }),
        ...(changed.includes("phoneNumber") && { phoneNumber: data.phoneNumber }),
        ...(changed.includes("role") && { role: data.role }),
      },
    });
  }

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit(save)}>
      {fields
        // The email stays, the new password link goes to it
        .filter(({ name }) => !opened || name !== "email")
        .map(({ name, type, dir }) => (
          <div key={name} className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-${name}`}>{t(name)}</Label>
            <Input
              id={`${id}-${name}`}
              {...register(name)}
              type={type}
              dir={dir}
              className={dir === "ltr" ? "rtl:text-right" : undefined}
              // The owner's own saved details must not be filled in here
              autoComplete="off"
              autoCapitalize={name === "name" ? undefined : "none"}
              spellCheck={false}
              readOnly={isSaving}
              isError={!!errors[name]}
              aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
            />
            <ErrorField id={`${id}-${name}-error`} error={errors[name]} />
          </div>
        ))}

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${id}-role`}>{t("role")}</Label>
        <Controller
          control={control}
          name="role"
          render={({ field: { ref, value, onChange, ...field } }) => (
            <Select
              {...field}
              items={roles}
              // Null shows the placeholder
              value={value || null}
              onValueChange={(next) => onChange(next ?? "")}
              disabled={isOwnAccount || isSaving}
            >
              <SelectTrigger
                ref={ref}
                id={`${id}-role`}
                className="w-full"
                aria-required
                aria-invalid={!!errors.role || undefined}
                aria-describedby={`${id}-role-error ${id}-permissions`}
              >
                <SelectValue placeholder={t("chooseRole")} />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {roles.map((role) => (
                    <SelectItem key={role.value} value={role.value}>
                      {role.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        />
        <ErrorField id={`${id}-role-error`} error={errors.role} />
        <div id={`${id}-permissions`} className="text-xs leading-5 text-muted-foreground">
          {isOwnAccount && <p>{t("ownRole")}</p>}
          {values.role && (
            <>
              <p className="font-bold">{t("permissionsTitle")}</p>
              <ul>
                {rolePermissions[values.role].map((permission) => (
                  <li key={permission} className="flex items-start gap-1.5">
                    <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-success" />
                    {t(`permissions.${permission}`)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      <Alert variant="info" role="note">
        <Info aria-hidden="true" />
        <AlertTitle>{t(opened ? "editNote" : "addNote")}</AlertTitle>
      </Alert>
      <ErrorBox error={error} />

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSaving} onClick={onCancel}>
          {t("cancel")}
        </Button>
        {/* Keeps the keyboard focus here while it saves */}
        <Button
          type="submit"
          loading={isSaving}
          disabled={!hasChanges}
          focusableWhenDisabled={isSaving}
        >
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
