"use client";

import { MapPin } from "lucide-react";
import { setWorkerUrl } from "maplibre-gl";
import { useLocale } from "next-intl";
import { useMemo, useState } from "react";
import { Map, Marker } from "react-map-gl/maplibre";
import { Skeleton } from "@/components/ui/skeleton";
import { getMapStyle } from "@/shared/_utils/map-style.utils";

type LocationMapProps = {
  latitude: number;
  longitude: number;
  title: string;
  onError: () => void;
};

// MapLibre 6 can't find its worker file by itself when the app is bundled
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

export function LocationMap({ latitude, longitude, title, onError }: LocationMapProps) {
  const locale = useLocale();
  const [isReady, setIsReady] = useState(false);
  const mapStyle = useMemo(() => getMapStyle(locale), [locale]);

  return (
    <div dir="ltr" className="relative h-34 overflow-hidden rounded-lg bg-muted">
      <Map
        initialViewState={{ latitude, longitude, zoom: 15 }}
        mapStyle={mapStyle}
        interactive={false}
        locale={{ "Map.Title": title }}
        attributionControl={{ compact: true }}
        onLoad={() => setIsReady(true)}
        // One missing tile later on shouldn't hide a working map
        onError={() => !isReady && onError()}
      >
        <Marker latitude={latitude} longitude={longitude} anchor="bottom">
          <MapPin
            aria-hidden="true"
            className="size-8 fill-primary text-primary [&_circle]:fill-card"
          />
        </Marker>
      </Map>
      {!isReady && <Skeleton className="absolute inset-0" />}
    </div>
  );
}
