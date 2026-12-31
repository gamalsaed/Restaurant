import { queryOptions, useQueries } from "@tanstack/react-query";
import { hideDataOnAccessError, shouldRetry } from "@/features/admin-orders/_utils/admin-orders-query.utils";
import type { ProductInput } from "@/shared/_schemas/admin-products.schema";
import { getComboTotal, getComponentProblem, getCurrentPrice } from "@/shared/_utils/combo.utils";
import { fetchProduct } from "../_services/products-client.service";
import type { ComboLine } from "../_types/products.types";

export const componentsKey = (userId: string) => ["admin", userId, "products", "component"] as const;

// Not the copy a form is open on: this one loads again after every save
export const componentOptions = (userId: string, id: string) =>
  queryOptions({
    queryKey: [...componentsKey(userId), id] as const,
    queryFn: (context) => hideDataOnAccessError(context, userId, fetchProduct(id, context.signal)),
    retry: shouldRetry,
  });

// The chosen items with today's names and prices
export function useComboComponents(userId: string, items: ProductInput["comboItems"]) {
  // The same product can be there with two choices
  const ids = [...new Set(items.map(({ productId }) => productId))];
  const queries = useQueries({ queries: ids.map((id) => componentOptions(userId, id)) });

  const lines: ComboLine[] = items.map(({ productId, variantId = null, quantity }) => {
    const { data, dataUpdatedAt } = queries[ids.indexOf(productId)];
    const product = data?.data;
    const component = product && { ...product, isCombo: product.kind === "COMBO" };
    return {
      productId,
      variantId,
      quantity,
      product,
      // A discount can start or end, so the price is the one from when it was loaded
      price: component ? getCurrentPrice(component, variantId, dataUpdatedAt) : null,
      problem: component ? getComponentProblem(component, variantId) : null,
    };
  });

  return {
    lines,
    // Undefined until every price is here. Null when one of them is unknown
    total: lines.every(({ product }) => product) ? getComboTotal(lines) : undefined,
    isError: queries.some(({ isError }) => isError),
    refetch: () => queries.forEach((query) => query.isError && void query.refetch()),
  };
}
