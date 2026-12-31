import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { getDriver } from "../_services/driver.service";
import { DriverHome } from "./_components/driver-home";

export default function DriverPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const { id } = await getDriver();
  const { timeZone, currency } = await getRestaurantSettings();
  return <DriverHome key={id} userId={id} timeZone={timeZone} currency={currency} />;
}
