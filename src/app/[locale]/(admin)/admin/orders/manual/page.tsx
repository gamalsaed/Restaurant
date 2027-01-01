import { Suspense } from "react";
import { getAdmin } from "../../../_services/admin.service";
import { can } from "@/lib/permissions";
import { manualMenu } from "@/shared/_services/manual-order.service";
import { getRestaurantSettings } from "@/features/admin-orders/_services/restaurant-settings.service";
import { ManualForm } from "./_components/manual-form";

async function Content() {
  const user = await getAdmin("orders.process");
  const { currency } = await getRestaurantSettings();
  return <ManualForm currency={currency} lookup={can(user.role, "customers.manage")} products={await manualMenu()} />;
}

export default function Page() {
  return <Suspense><Content /></Suspense>;
}
