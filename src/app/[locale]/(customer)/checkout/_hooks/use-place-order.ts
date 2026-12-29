import {
  mutationOptions,
  type QueryClient,
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useContext } from "react";
import { toast } from "sonner";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";
import { sendOrder } from "../_services/place-order-client.service";
import type { PlaceOrderVariables } from "../_types/checkout.types";
import {
  buildOrderRequest,
  clearSubmission,
  getFingerprint,
  getProblem,
  isAddressProblem,
  isRefused,
  isSameCart,
  PlaceOrderError,
  readSubmission,
  saveSubmission,
} from "../_utils/place-order.utils";

// Later than this, the same cart is more likely a new order than another try
const retryTime = 60 * 60 * 1000;

type PlaceOrderOptions = {
  // Undefined for guests
  userId: string | undefined;
  // The cart as it's saved now, another tab could have changed it
  getLatestItems: () => CartItem[];
  // False when it can't tell if everything ordered is out of the cart
  removeItems: (items: CartItem[]) => boolean;
  onPlaced: (order: PlacedOrder, isCartCleared: boolean) => void;
};

const getMutationKey = (userId: string | undefined) => ["place-order", userId];

export const placeOrderOptions = (
  client: QueryClient,
  { userId, getLatestItems, removeItems, onPlaced }: PlaceOrderOptions,
) => {
  // The saved key goes away together with the items, so they are removed only once,
  // even when two tabs get the answer. The order is safe by now, so nothing here may fail it
  function clearCart(items: CartItem[], submissionKey: string) {
    try {
      if (userId && readSubmission(userId)?.submissionKey === submissionKey) {
        const isCleared = removeItems(items);
        clearSubmission(userId, submissionKey);
        return isCleared;
      }
      return !getLatestItems().some(({ id }) => items.some((item) => item.id === id));
    } catch {
      // The key is still saved, so sending this cart again only returns the same order
      return false;
    }
  }

  return mutationOptions({
    mutationKey: getMutationKey(userId),
    mutationFn: async ({ values, items, isConfirmed }: PlaceOrderVariables) => {
      if (!userId) throw new PlaceOrderError("signedOut");
      if (!isSameCart(getLatestItems(), items)) throw new PlaceOrderError("cartChanged");

      const request = buildOrderRequest(values, items);
      const fingerprint = await getFingerprint(request);

      // Nothing is awaited from here until the key is saved, so two tabs can't both make one
      const saved = readSubmission(userId);
      const isRetry = saved?.fingerprint === fingerprint && Date.now() - saved.sentAt < retryTime;
      if (saved && !isRetry && !isConfirmed) throw new PlaceOrderError("unconfirmed");

      const submissionKey = isRetry ? saved.submissionKey : crypto.randomUUID();
      // Saved before sending, so it's still here if the page closes before the answer
      if (!isRetry) saveSubmission(userId, { submissionKey, fingerprint, sentAt: Date.now() });

      try {
        return { order: await sendOrder({ submissionKey, ...request }), submissionKey };
      } catch (error) {
        if (isRefused(error, isRetry)) clearSubmission(userId, submissionKey);
        throw error;
      }
    },
    // Offline should fail right away. By default it waits, and could order much later
    networkMode: "always",
    // Only the customer may try again
    retry: false,
    // Here and not in mutate(), because those don't run after the customer leaves the page
    onSuccess: ({ order, submissionKey }, { items }) =>
      onPlaced(order, clearCart(items, submissionKey)),
    onError: (error) => {
      // The address or its area changed since the page was opened
      if (isAddressProblem(getProblem(error))) {
        client.invalidateQueries({ queryKey: ["addresses", userId] });
      }
    },
  });
};

export function usePlaceOrder(userId: string | undefined, getLatestItems: () => CartItem[]) {
  const t = useTranslations("CheckoutPage");
  const tStatus = useTranslations("OrderStatus");
  const client = useQueryClient();
  const { removeItems } = useContext(CartContext);

  function onPlaced({ number, total, status, replayed }: PlacedOrder, isCartCleared: boolean) {
    const description = [
      t("placed.total", { price: Number(total) }),
      // It could have been accepted or cancelled since the first try
      replayed && t("placed.replayed", { status: tStatus(status) }),
      !isCartCleared && t("placed.checkCart"),
    ];
    toast.success(t("placed.title", { number: String(number) }), {
      description: description.filter(Boolean).join(" "),
      duration: 12_000,
      // On a dark device its own color is almost white, and this site is always light
      classNames: { description: "text-muted-foreground!" },
    });
  }

  const { mutate, reset, error, variables } = useMutation(
    placeOrderOptions(client, { userId, getLatestItems, removeItems, onPlaced }),
  );
  const mutationKey = getMutationKey(userId);
  // Counts an order that is still being sent from before the page was left and opened again
  const isPending = useIsMutating({ mutationKey }) > 0;
  // Asks the client and not isPending, which is one render late for a fast double click
  const isRunning = () => client.isMutating({ mutationKey }) > 0;

  return {
    placeOrder: (values: CheckoutSchemaType, items: CartItem[]) => {
      if (!isRunning()) mutate({ values, items });
    },
    // Sends the same order again after the warning
    confirmOrder: () => {
      if (!isRunning() && variables) mutate({ ...variables, isConfirmed: true });
    },
    reset: () => {
      if (!isRunning()) reset();
    },
    isPending,
    error,
    sentItems: variables?.items ?? [],
  };
}
