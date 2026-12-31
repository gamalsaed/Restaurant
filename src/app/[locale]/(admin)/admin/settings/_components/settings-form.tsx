import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useUpdateSettings } from "@/features/admin-settings/_hooks/use-update-settings";
import {
  buildSettingsFormSchema,
  getSettingsFieldMessage,
} from "@/features/admin-settings/_schemas/admin-settings.schema";
import { SettingsRequestError } from "@/features/admin-settings/_services/admin-settings-client.service";
import type {
  SettingsFormField,
  SettingsFormValues,
} from "@/features/admin-settings/_types/admin-settings.types";
import {
  getSettingsChanges,
  toFormValues,
} from "@/features/admin-settings/_utils/admin-settings-form.utils";
import { ErrorBox } from "@/shared/components/error-box";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import type { SettingsFormProps } from "../_types/settings-page.types";
import { LocationCard } from "./location-card";
import { OperationsCard } from "./operations-card";
import { RestaurantInfoCard } from "./restaurant-info-card";
import { SettingsHeader } from "./settings-header";

// 401 and 403 aren't here, the page itself changes for those
function getProblem(error: Error) {
  if (error.cause === 401 || error.cause === 403) return undefined;
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without an answer, or with a broken one, it may have been saved
  return error instanceof SettingsRequestError ? "failed" : "unknown";
}

export function SettingsForm({
  userId,
  defaults,
  delivery,
  latest,
  hasRefreshError,
  onReload,
}: SettingsFormProps) {
  const t = useTranslations("Admin.Settings");
  // The copy the form was filled from. A save sends its version
  const [opened, setOpened] = useState(latest);
  const [isReloading, setReloading] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, error, variables, reset: resetSave } = useUpdateSettings(userId);

  const messages = {
    required: t("validation.required"),
    name: t("validation.name"),
    email: t("validation.email"),
    phone: t("validation.phone"),
    address: t("validation.address"),
    time: t("validation.time"),
    amount: t("validation.amount"),
    timesPair: t("validation.timesPair"),
    timesEqual: t("validation.timesEqual"),
    location: t("Location.invalid"),
  };
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(buildSettingsFormSchema(opened, messages)),
    defaultValues: toFormValues(opened),
  });
  const { control, handleSubmit, reset, setError } = form;
  const values = useWatch({ control }) as SettingsFormValues;
  const hasChanges = Object.keys(getSettingsChanges(values, opened)).length > 0;
  // The versions are dates written the same way, so they compare as text
  const isNewer = (latest.version ?? "") > (opened.version ?? "");

  // Move to a newer copy only when nothing typed would be lost
  if (
    !isPending &&
    isNewer &&
    (!hasChanges || Object.keys(getSettingsChanges(values, latest)).length === 0)
  ) {
    setOpened(latest);
  }

  // Only for a new copy. Next.js runs effects again on a page it kept, and that must not erase anything
  const filled = useRef(opened);
  useLayoutEffect(() => {
    if (filled.current === opened) return;
    filled.current = opened;
    reset(toFormValues(opened));
  }, [opened, reset]);

  // Next.js keeps this page when the admin leaves, so make saving ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      resetSave();
    };
  }, [resetSave]);

  // What went wrong belongs to the copy it was sent from
  const failure = error && variables?.expectedVersion === opened.version ? error : null;
  const isConflict = failure instanceof SettingsRequestError && failure.code === "SETTINGS_CHANGED";
  // Not while saving, our own change would look like someone else's
  const isStale = !isPending && (isConflict || isNewer);
  const problem = failure && !isConflict ? getProblem(failure) : undefined;

  function save(sent: SettingsFormValues) {
    // Two quick submits can both arrive before the button is disabled
    if (isSaving.current || isStale) return;
    const changes = getSettingsChanges(sent, opened);
    if (Object.keys(changes).length === 0) return;
    isSaving.current = true;
    mutate(
      { ...changes, expectedVersion: opened.version },
      {
        onSuccess: (saved) => {
          setOpened(saved);
          toast.success(t("success"));
        },
        onError: (refused) => {
          if (!(refused instanceof SettingsRequestError)) return;
          for (const field of refused.fields) {
            if (!(field in sent)) continue;
            const name = field as SettingsFormField;
            setError(name, { message: getSettingsFieldMessage(name, sent[name], messages) });
          }
        },
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  async function reload() {
    setReloading(true);
    const settings = await onReload();
    setReloading(false);
    // If it failed, keep what is typed and let the admin try again
    if (!settings) return;
    resetSave();
    filled.current = settings;
    reset(toFormValues(settings));
    setOpened(settings);
  }

  const currency = opened.isConfigured ? opened.currency : defaults.currency;
  const timeZone = opened.isConfigured ? opened.timezone : defaults.timeZone;

  return (
    <FormProvider {...form}>
      <form noValidate className="flex flex-col gap-5" onSubmit={(event) => void handleSubmit(save)(event)}>
        <SettingsHeader>
          <Button
            type="submit"
            className="w-full sm:w-auto"
            loading={isPending}
            disabled={!hasChanges || isStale}
            // Keeps the keyboard focus here while it saves
            focusableWhenDisabled={isPending}
          >
            {!isPending && <Check aria-hidden="true" />}
            {t("save")}
          </Button>
        </SettingsHeader>

        {!opened.isConfigured && (
          <Alert variant="info" role="note">
            <Info aria-hidden="true" />
            <AlertTitle>{t("setup.title")}</AlertTitle>
            <AlertDescription>{t("setup.text")}</AlertDescription>
          </Alert>
        )}
        {hasRefreshError && <ErrorBox error={t("refreshFailed")} />}
        {isStale && (
          <div className="flex flex-col items-start gap-2">
            <ErrorBox error={t("conflict.text")} />
            <ConfirmDialog
              title={t("conflict.confirmTitle")}
              text={t("conflict.confirmText")}
              confirm={t("conflict.confirm")}
              cancel={t("conflict.cancel")}
              onConfirm={reload}
              trigger={
                <Button type="button" variant="outline" loading={isReloading}>
                  {t("conflict.reload")}
                </Button>
              }
            />
          </div>
        )}
        <ErrorBox error={problem && t(`errors.${problem}`)} />

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <RestaurantInfoCard currency={currency} timeZone={timeZone} isSaving={isPending} />
          <OperationsCard
            opened={opened}
            saved={latest}
            currency={currency}
            delivery={delivery}
            isSaving={isPending}
          />
        </div>
        <LocationCard opened={opened} isSaving={isPending} />
      </form>
    </FormProvider>
  );
}
