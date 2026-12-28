"use client";

import { MapPin, Minus, Plus } from "lucide-react";
import { setWorkerUrl } from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Map, Marker } from "react-map-gl/maplibre";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBox } from "@/shared/components/error-box";
import type { AddressLocationMapProps } from "@/shared/_types/address-editor.types";
import { DEFAULT_CENTER } from "@/shared/_utils/coordinates.utils";
import { mapTilerKey } from "@/shared/_utils/geocoding.utils";
import { getMapStyle } from "@/shared/_utils/map-style.utils";
import { DeliveryStatusMessage } from "./delivery-status-message";

// MapLibre 6 can't find its worker file by itself when the app is bundled
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export function AddressLocationMap({
  mapRef,
  location,
  onLocationChange,
  delivery,
}: AddressLocationMapProps) {
  const t = useTranslations("AddressPage.map");
  const locale = useLocale();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const mapStyle = useMemo(() => getMapStyle(locale), [locale]);

  const pin = location ?? DEFAULT_CENTER;

  return (
    <Card className="gap-3.5 p-4 md:p-5.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">{t("hint")}</p>
        <div className="flex gap-2">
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
      </div>

      {!mapTilerKey && <ErrorBox error={t("missingKey")} />}
      {state === "failed" && <ErrorBox error={t("failed")} />}

      {mapTilerKey && (
        <div dir="ltr" className="relative h-80 overflow-hidden rounded-lg bg-muted md:h-105">
          <Map
            ref={mapRef}
            initialViewState={{ ...pin, zoom: location ? 16 : 12 }}
            mapStyle={mapStyle}
            attributionControl={{ compact: true }}
            onLoad={() => setState("ready")}
            onError={({ error }) => {
              console.error(error);
              // One missing tile later on shouldn't hide a working map
              setState((current) => (current === "ready" ? current : "failed"));
            }}
            onClick={({ lngLat }) =>
              onLocationChange({ latitude: lngLat.lat, longitude: lngLat.lng })
            }
          >
            <Marker
              {...pin}
              draggable
              anchor="bottom"
              // A click on the pin isn't a click on the map behind it
              onClick={({ originalEvent }) => originalEvent.stopPropagation()}
              onDragEnd={({ lngLat }) =>
                onLocationChange({ latitude: lngLat.lat, longitude: lngLat.lng })
              }
            >
              <div className="relative">
                <span className="absolute -inset-2.5 rounded-full bg-primary/15" />
                <MapPin
                  aria-hidden="true"
                  className="relative size-10 fill-primary text-primary [&_circle]:fill-card"
                />
              </div>
            </Marker>
          </Map>
          {state === "loading" && <Skeleton className="absolute inset-0" />}
        </div>
      )}

      <div role="status">
        <DeliveryStatusMessage delivery={delivery} />
      </div>
    </Card>
  );
}
