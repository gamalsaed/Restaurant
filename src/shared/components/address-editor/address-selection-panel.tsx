"use client";

import { Check, LocateFixed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import type { AddressSelectionPanelProps } from "@/shared/_types/address-editor.types";
import { canUseLocation } from "@/shared/_utils/address-editor.utils";
import { formatCoordinates } from "@/shared/_utils/coordinates.utils";
import { GeolocationFailedError } from "@/shared/_utils/geolocation.utils";
import { AddressSearch } from "./address-search";
import { DeliveryStatusMessage } from "./delivery-status-message";

export function AddressSelectionPanel({
  location,
  formattedAddress,
  isAddressLoading,
  isAddressError,
  onAddressRetry,
  isLocating,
  locatingError,
  onLocate,
  delivery,
  source,
  onSuggestionSelect,
  onConfirm,
}: AddressSelectionPanelProps) {
  const t = useTranslations("AddressPage");
  const isUndeliverable =
    delivery.status === "outside" ||
    delivery.status === "ambiguous" ||
    delivery.status === "unconfigured";

  return (
    <Card className="gap-3.5 p-4 md:p-5.5">
      <AddressSearch onSelect={onSuggestionSelect} />

      <Button
        type="button"
        variant="outline"
        className="w-full"
        loading={isLocating}
        onClick={onLocate}
      >
        {t("currentLocation.button")}
        <LocateFixed aria-hidden="true" className="size-4.5" />
      </Button>
      {locatingError && (
        <ErrorBox
          error={t(
            `currentLocation.errors.${
              locatingError instanceof GeolocationFailedError ? locatingError.reason : "unavailable"
            }`,
          )}
        />
      )}

      <Separator />

      <h2 className="text-[21px] leading-7.5 font-bold">{t("selected.title")}</h2>
      {location ? (
        <div className="flex flex-col gap-2">
          {isAddressLoading && <Skeleton className="h-5 w-3/4" />}
          {formattedAddress && <p className="text-[15px] leading-5.5">{formattedAddress}</p>}
          {!isAddressLoading && !formattedAddress && (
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
      {location && source === "account" && isUndeliverable && (
        <p className="text-sm text-muted-foreground">{t("delivery.canStillSave")}</p>
      )}

      <Button
        type="button"
        className="w-full"
        disabled={!location || isAddressLoading || !canUseLocation(delivery.status, source)}
        onClick={onConfirm}
      >
        {t("confirm")}
        <Check aria-hidden="true" className="size-4.5" />
      </Button>
    </Card>
  );
}
