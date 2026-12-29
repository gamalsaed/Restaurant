import type { OrderAction, OrderStatus } from "@/generated/prisma/enums";
import type {
  AdminOrderAddress,
  AdminOrderDetails,
  AdminOrderItem,
} from "@/features/admin-orders/_types/admin-order-details.types";

export type OrderState = OrderStatus | "REASSIGNED" | "FAILURE_CLOSED";

// The status, with the two cases that only the delivery attempts know about
export function getOrderState({ status, deliveryAttempts }: AdminOrderDetails): OrderState {
  if (
    status === "OUT_FOR_DELIVERY" &&
    deliveryAttempts.some(({ resolution }) => resolution === "REASSIGNED")
  ) {
    return "REASSIGNED";
  }
  if (status === "FAILED_DELIVERY" && deliveryAttempts.at(-1)?.resolution === "CLOSED") {
    return "FAILURE_CLOSED";
  }
  return status;
}

// Why it was rejected or cancelled, from the last time it happened
export const getReason = ({ events }: AdminOrderDetails, action: OrderAction) =>
  events.findLast((event) => event.action === action)?.reason;

// Older orders have no English names
export const getName = (locale: string, nameAr: string, nameEn: string | null) =>
  (locale === "en" && nameEn) || nameAr;

// "164.00" is 16400 piasters. Whole numbers, so adding and subtracting stays exact
const toPiasters = (money: string) => Number(money.replace(".", ""));

// The saved total already has the extras in it, so the item's own part is what is left without them.
// null when the saved prices don't add up to it, then only the total can be trusted
export function splitLineTotal({
  lineTotal,
  unitPrice,
  quantity,
  weightGrams,
  extras,
}: Pick<AdminOrderItem, "lineTotal" | "unitPrice" | "quantity" | "weightGrams" | "extras">) {
  const extraAmounts = extras.map(
    (extra) => toPiasters(extra.unitPrice) * extra.quantityPerItem * quantity,
  );
  const base = extraAmounts.reduce((rest, amount) => rest - amount, toPiasters(lineTotal));

  // A weight can give part of a piaster, which checkout had to round for each piece
  const expected = (toPiasters(unitPrice) * (weightGrams ?? 1000) * quantity) / 1000;
  if (Math.abs(base - expected) > (weightGrams ? quantity : 0)) return null;

  return { base: base / 100, extras: extraAmounts.map((amount) => amount / 100) };
}

// People often write the landmark or the area in the address itself
export function getExtraPlaces({ formattedAddress, landmark, zoneName }: AdminOrderAddress) {
  const isNew = (text: string | null) => (text && !formattedAddress.includes(text) ? text : null);
  return { landmark: isNew(landmark), zoneName: isNew(zoneName) };
}
