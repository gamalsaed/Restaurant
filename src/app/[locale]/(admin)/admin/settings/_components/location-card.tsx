import { LocateFixed, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { useFormContext } from "react-hook-form";
import type { MapRef } from "react-map-gl/maplibre";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SettingsFormValues } from "@/features/admin-settings/_types/admin-settings.types";
import { AddressSearch } from "@/shared/components/address-editor/address-search";
import { ErrorBox } from "@/shared/components/error-box";
import { ErrorField } from "@/shared/components/error-field";
import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import { formatCoordinates, toLngLat } from "@/shared/_utils/coordinates.utils";
import { GeolocationFailedError } from "@/shared/_utils/geolocation.utils";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { useRestaurantLocation } from "../_hooks/use-restaurant-location";
import type { LocationCardProps } from "../_types/settings-page.types";
import { getView } from "../_utils/location-view.utils";

// The map is big and needs the browser, so it loads by itself.
// If its code can't load, only the map is missing and not the whole form
const LocationMap = dynamic(
  () =>
    import("./location-map").then(
      ({ LocationMap }) => LocationMap,
      () => MapUnavailable,
    ),
  { ssr: false, loading: () => <Skeleton className="h-80 rounded-lg md:h-105" /> },
);

function MapUnavailable() {
  const t = useTranslations("Admin.Settings.Location");
  return <ErrorBox error={t("mapFailed")} />;
}

export function LocationCard({ opened, isSaving }: LocationCardProps) {
  const t = useTranslations("Admin.Settings.Location");
  const mapRef = useRef<MapRef>(null);
  const {
    formState: { errors },
  } = useFormContext<SettingsFormValues>();
  const {
    location,
    formattedAddress,
    isUnsaved,
    isAddressLoading,
    isAddressError,
    retryAddress,
    isLocating,
    locatingError,
    locate,
    select,
    clear,
  } = useRestaurantLocation(opened, isSaving);

  function moveCamera(place: Coordinates | null) {
    const view = getView(place);
    mapRef.current?.flyTo({ center: toLngLat(view), zoom: view.zoom });
  }

  const goTo = (place: Coordinates, address?: string) => moveCamera(select(place, address));

  return (
    <Card className="gap-4 p-4 md:p-5">
      <div>
        <h2 className="text-xl leading-8 font-bold">{t("title")}</h2>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("description")}</p>
      </div>

      {/* Nothing here can change while a save is on its way */}
      <div className="flex flex-col gap-4" inert={isSaving}>
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div
              className="min-w-0 flex-1"
              // Enter picks a suggestion, it must never save the settings
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
            >
              <AddressSearch
                onSelect={(suggestion) =>
                  goTo(suggestion.location, suggestion.address.formattedAddress)
                }
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="lg"
              loading={isLocating}
              onClick={() => locate((place) => goTo(place))}
            >
              {!isLocating && <LocateFixed aria-hidden="true" />}
              {t("useCurrent")}
            </Button>
          </div>
          <p className="text-xs leading-4.5 text-muted-foreground">{t("currentHint")}</p>
        </div>
        {locatingError && (
          <ErrorBox
            error={t(
              `errors.${
                locatingError instanceof GeolocationFailedError
                  ? locatingError.reason
                  : "unavailable"
              }`,
            )}
          />
        )}

        <LocationMap
          mapRef={mapRef}
          location={location}
          disabled={isSaving}
          onSelect={(place) => select(place)}
        />

        <div role="status" className="flex flex-col gap-2">
          {location ? (
            <dl className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="min-w-0">
                <dt className="text-[13px] font-bold">{t("address")}</dt>
                <dd className="wrap-anywhere">
                  {isAddressLoading ? (
                    <>
                      <Skeleton className="my-1 h-5 w-3/4" />
                      <span className="text-xs text-muted-foreground">{t("addressLoading")}</span>
                    </>
                  ) : formattedAddress ? (
                    <bdi>{formattedAddress}</bdi>
                  ) : (
                    <span className={isAddressError ? "text-warning" : "text-muted-foreground"}>
                      {t(isAddressError ? "addressError" : "noAddress")}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] font-bold">{t("coordinates")}</dt>
                <dd>
                  <bdi dir="ltr">{formatCoordinates(location)}</bdi>
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-muted-foreground">{t("empty")}</p>
          )}
        </div>
        {isAddressError && (
          <Button type="button" variant="link" className="self-start px-0" onClick={retryAddress}>
            {t("retry")}
          </Button>
        )}
        <p role="status" className="text-xs leading-4.5 font-bold text-warning empty:sr-only">
          {isUnsaved && t("unsaved")}
        </p>

        {location && (
          <div>
            <ConfirmDialog
              title={t("clearTitle")}
              text={t("clearText")}
              confirm={t("clearConfirm")}
              cancel={t("clearCancel")}
              onConfirm={() => {
                clear();
                moveCamera(null);
              }}
              trigger={
                <Button type="button" variant="outline">
                  <Trash2 aria-hidden="true" />
                  {t("clear")}
                </Button>
              }
            />
          </div>
        )}
      </div>
      <ErrorField error={errors.latitude ?? errors.longitude ?? errors.formattedAddress} />
    </Card>
  );
}
