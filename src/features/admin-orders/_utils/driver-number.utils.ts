import { maxInt } from "../_schemas/admin-orders.schema";

// The driver number a search asks for: 5, #5 or DRV-005, or null.
// Without the prefix, "010" is only part of a phone number
export function parseDriverNumber(search: string) {
  const [, digits] = /^(?:#?(?=[1-9])|DRV-?)(\d+)$/i.exec(search) ?? [];
  return digits && Number(digits) <= maxInt ? Number(digits) : null;
}
