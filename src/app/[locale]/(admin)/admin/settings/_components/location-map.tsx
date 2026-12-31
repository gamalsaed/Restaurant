"use client";

import { MapPin, Minus, Plus } from "lucide-react";
import { type LngLat, setWorkerUrl } from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Map, Marker } from "react-map-gl/maplibre";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import { toLngLat } from "@/shared/_utils/coordinates.utils";
import { mapTilerKey } from "@/shared/_utils/geocoding.utils";
import { getMapStyle } from "@/shared/_utils/map-style.utils";
import type { LocationMapProps } from "../_types/settings-page.types";
import { getView } from "../_utils/location-view.utils";

// MapLibre 6 can't find its worker file by itself when the app is bundled
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

// The map can be dragged around the world, so a point can come with a longitude past 180
function toCoordinates(point: LngLat) {
  const { lat, lng } = point.wrap();
  return { latitude: lat, longitude: lng };
}

export function LocationMap({ mapRef, location, disabled, onSelect }: LocationMapProps) {
  const t = useTranslations("Admin.Settings.Location");
  const locale = useLocale();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const mapStyle = useMemo(() => getMapStyle(locale), [locale]);
  const latitude = location?.latitude;
  const longitude = location?.longitude;

  // Reloading the settings can put the pin somewhere off the screen
  useEffect(() => {
    const map = mapRef.current;
    if (!map || latitude === undefined || longitude === undefined) return;
    const view = getView({ latitude, longitude });
    if (!map.getBounds().contains(toLngLat(view))) {
      map.flyTo({ center: toLngLat(view), zoom: view.zoom });
    }
  }, [mapRef, latitude, longitude]);

  if (!mapTilerKey) return <ErrorBox error={t("missingKey")} />;

  return (
    <div className="flex flex-col gap-2">
      {state === "failed" && <ErrorBox error={t("mapFailed")} />}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("zoomOut")}
          disabled={state !== "ready"}
          onClick={() => mapRef.current?.zoomOut()}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("zoomIn")}
          disabled={state !== "ready"}
          onClick={() => mapRef.current?.zoomIn()}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>

      <div dir="ltr" className="relative h-80 overflow-hidden rounded-lg bg-muted md:h-105">
        <Map
          ref={mapRef}
          // Only where the camera starts. The city's center is never picked for the admin
          initialViewState={getView(location)}
          mapStyle={mapStyle}
          attributionControl={{ compact: true }}
          locale={{ "Map.Title": t("map"), "Marker.Title": t("marker") }}
          onLoad={() => setState("ready")}
          onError={({ error }) => {
            console.error(error);
            // One missing tile later on shouldn't hide a working map
            setState((current) => (current === "ready" ? current : "failed"));
          }}
          onClick={({ lngLat }) => {
            if (!disabled) onSelect(toCoordinates(lngLat));
          }}
        >
          {location && (
            <Marker
              {...location}
              draggable={!disabled}
              anchor="bottom"
              // A click on the pin isn't a click on the map behind it
              onClick={({ originalEvent }) => originalEvent.stopPropagation()}
              onDragEnd={({ lngLat }) => onSelect(toCoordinates(lngLat))}
            >
              <div className="relative">
                <span className="absolute -inset-2.5 rounded-full bg-primary/15" />
                <MapPin
                  aria-hidden="true"
                  className="relative size-10 fill-primary text-primary [&_circle]:fill-card"
                />
              </div>
            </Marker>
          )}
        </Map>
        {state === "loading" && <Skeleton className="absolute inset-0" />}
      </div>
    </div>
  );
}
