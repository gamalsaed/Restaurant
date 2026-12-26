"use client";

import { useMutation } from "@tanstack/react-query";
import { Check, LocateFixed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import type { AddressSelectionPanelProps } from "../_types/address.types";
import { formatCoordinates } from "../_utils/coordinates.utils";
import { GeolocationFailedError, getCurrentCoordinates } from "../_utils/geolocation.utils";
import { AddressSearch } from "./address-search";
import { DeliveryStatusMessage } from "./delivery-status-message";

export function AddressSelectionPanel({
  location,
  address,
  isAddressLoading,
  isAddressError,
  onAddressRetry,
  delivery,
  onLocationSelect,
  onSuggestionSelect,
  onConfirm,
}: AddressSelectionPanelProps) {
  const t = useTranslations("AddressPage");
  const currentLocation = useMutation({
    mutationFn: getCurrentCoordinates,
    onSuccess: onLocationSelect,
  });

  return (
    <Card className="gap-3.5 p-4 md:p-5.5">
      <AddressSearch
        onSelect={(suggestion) => {
          currentLocation.reset();
          onSuggestionSelect(suggestion);
        }}
      />

      <Button
        type="button"
        variant="outline"
        className="w-full"
        loading={currentLocation.isPending}
        onClick={() => currentLocation.mutate()}
      >
        {t("currentLocation.button")}
        <LocateFixed aria-hidden="true" className="size-4.5" />
      </Button>
      {currentLocation.error && (
        <ErrorBox
          error={t(
            `currentLocation.errors.${
              currentLocation.error instanceof GeolocationFailedError
                ? currentLocation.error.reason
                : "unavailable"
            }`,
          )}
        />
      )}

      <Separator />

      <h2 className="text-[21px] leading-7.5 font-bold">{t("selected.title")}</h2>
      {location ? (
        <div className="flex flex-col gap-2">
          {isAddressLoading && <Skeleton className="h-5 w-3/4" />}
          {address && <p className="text-[15px] leading-5.5">{address.formattedAddress}</p>}
          {!isAddressLoading && !address && (
            <p className="text-sm text-muted-foreground">
              {t(isAddressError ? "selected.error" : "selected.notFound")}
            </p>
          )}
          {isAddressError && (
            <Button
              type="button"
              variant="link"
              className="self-start px-0"
              onClick={onAddressRetry}
            >
              {t("selected.retry")}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            <bdi dir="ltr">{formatCoordinates(location)}</bdi>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("selected.empty")}</p>
      )}

      {location && <DeliveryStatusMessage delivery={delivery} />}

      <Button
        type="button"
        className="w-full"
        disabled={!location || isAddressLoading || delivery.status !== "available"}
        onClick={onConfirm}
      >
        {t("confirm")}
        <Check aria-hidden="true" className="size-4.5" />
      </Button>
    </Card>
  );
}
