import type { Coordinates } from "@/shared/_types/delivery-zone.types";
import { DEFAULT_CENTER } from "@/shared/_utils/coordinates.utils";

// Street level for a chosen place, the whole city when there is none
export function getView(location: Coordinates | null) {
  return { ...(location ?? DEFAULT_CENTER), zoom: location ? 16 : 12 };
}
