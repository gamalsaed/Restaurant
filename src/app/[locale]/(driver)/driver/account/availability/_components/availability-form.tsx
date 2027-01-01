"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { DriverAccount } from "@/shared/_types/driver-orders.types";
import { ErrorBox } from "@/shared/components/error-box";
import { DriverProblem } from "../../../../_components/driver-problem";
import { InfoNote } from "../../../../_components/info-note";
import { driverKeys, useDriverAccount } from "../../../../_hooks/use-driver-queries";
import { sendAvailability } from "../../../../_services/driver-client.service";

export function AvailabilityForm({ userId }: { userId: string }) {
  const t = useTranslations("Driver.availability");
  const queryClient = useQueryClient();
  const { data: account, error: loadError, refetch } = useDriverAccount(userId);
  // null until the driver picks one, so it follows what the restaurant changes
  const [choice, setChoice] = useState<boolean | null>(null);
  const queryKey = driverKeys.account(userId);

  const { mutate, reset, isPending, isSuccess, error } = useMutation({
    networkMode: "always",
    mutationFn: ({ isAvailable, version }: { isAvailable: boolean; version: string }) =>
      sendAvailability(isAvailable, version),
    onSuccess: async ({ isAvailable, availability, availabilityVersion }) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<DriverAccount>(
        queryKey,
        (old) => old && { ...old, isAvailable, availability, availabilityVersion },
      );
      setChoice(null);
      // The answer has no state, and the dashboard shows the switch too
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: driverKeys.orders(userId) });
    },
    // Changed somewhere else, or the answer got lost. The next try needs the new version
    onError: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  if (!account) {
    return loadError ? (
      <DriverProblem error={loadError} onRetry={() => refetch()} />
    ) : (
      <Skeleton className="h-80 w-full" />
    );
  }

  const isAvailable = choice ?? account.isAvailable;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        mutate({ isAvailable, version: account.availabilityVersion });
      }}
    >
      <RadioGroup
        aria-label={t("title")}
        className="gap-3"
        value={isAvailable ? "on" : "off"}
        disabled={isPending}
        onValueChange={(value) => {
          reset();
          setChoice(value === "on");
        }}
      >
        {(["on", "off"] as const).map((value) => (
          <Label
            key={value}
            className="cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 text-base has-data-checked:border-success has-data-checked:bg-success-surface"
          >
            <RadioGroupItem value={value} className="mt-1" />
            <span className="min-w-0">
              <span className="block">{t(`${value}.title`)}</span>
              <span className="block text-sm font-normal text-muted-foreground">
                {t(`${value}.description`)}
              </span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      <InfoNote title={t("noteTitle")}>{t("note")}</InfoNote>
      <ErrorBox error={error && t(error.cause === 409 ? "changed" : "error")} />
      {isSuccess && (
        <p role="status" className="text-sm font-bold text-success">
          {t("saved")}
        </p>
      )}
      <Button type="submit" loading={isPending} disabled={isAvailable === account.isAvailable}>
        {t("save")}
      </Button>
      {isSuccess && (
        <Link href="/driver/account" className={buttonVariants({ variant: "outline" })}>
          {t("back")}
        </Link>
      )}
    </form>
  );
}
