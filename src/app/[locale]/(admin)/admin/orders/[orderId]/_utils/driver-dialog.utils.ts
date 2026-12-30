import type { DriverOption } from "@/features/admin-orders/_types/admin-order-drivers.types";

// canAssign is the server's answer. Don't work it out here from the other fields
export const getSelectedDriver = (drivers: DriverOption[], selectedId: string | null) =>
  drivers.find(({ id, canAssign }) => id === selectedId && canAssign);

// Never send a driver from a list that is old or still loading
export const canConfirmDriver = (isFresh: boolean, selected: DriverOption | undefined) =>
  isFresh && selected !== undefined;

export const getDriverCode = (number: number) => `DRV-${String(number).padStart(3, "0")}`;
