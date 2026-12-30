import type { ReorderItems } from "@/shared/_types/reorder.types";

export type ReorderResult = ({ error: null } & ReorderItems) | { error: "unavailable" | "failed" };

// What the customer is asked to confirm. `added` are the places in `items` that fit in the cart
export type ReorderReview = { result: ReorderItems; added: number[] };
