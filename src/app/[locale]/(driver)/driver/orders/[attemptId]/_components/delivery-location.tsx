import dynamic from "next/dynamic";
import { Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { mapTilerKey } from "@/shared/_utils/geocoding.utils";

// The map is big and needs the browser, so it loads by itself. The link works without it
const LocationMap = dynamic(
  () =>
    import("@/shared/components/location-map").then(
      ({ LocationMap }) => LocationMap,
      () => MapUnavailable,
    ),
  { ssr: false, loading: () => <Skeleton className="h-34 rounded-lg" /> },
);

function MapUnavailable() {
  const t = useTranslations("Driver.details");

  return (
    <p className="flex h-34 items-center justify-center rounded-lg bg-muted px-4 text-center text-xs text-muted-foreground">
      {t("mapUnavailable")}
    </p>
  );
}

export function DeliveryLocation({ latitude, longitude }: { latitude: number; longitude: number }) {
  const t = useTranslations("Driver.details");
  const [hasFailed, setHasFailed] = useState(false);
  const directions = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });

  return (
    <Card className="gap-3.5 px-4 md:row-span-2">
      {mapTilerKey && !hasFailed ? (
        <LocationMap
          latitude={latitude}
          longitude={longitude}
          title={t("map")}
          onError={() => setHasFailed(true)}
        />
      ) : (
        <MapUnavailable />
      )}
      <a
        href={`https://www.google.com/maps/dir/?${directions}`}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ variant: "outline", className: "w-full" })}
      >
        <Navigation aria-hidden="true" className="text-primary" />
        {t("openMaps")}
      </a>
    </Card>
  );
}
