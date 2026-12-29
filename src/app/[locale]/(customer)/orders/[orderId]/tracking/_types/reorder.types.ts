import type { ReorderItems } from "@/shared/_types/reorder.types";

export type ReorderResult = ({ error: null } & ReorderItems) | { error: "unavailable" | "failed" };
