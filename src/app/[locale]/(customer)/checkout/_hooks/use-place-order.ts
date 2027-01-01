import {
  mutationOptions,
  type QueryClient,
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { CartItem } from "@/app/[locale]/(customer)/cart/_types/cart.types";
import { getRefusalNow } from "@/features/restaurant-availability/_services/availability-client.service";
import type { OrderingRefusal } from "@/features/restaurant-availability/_types/availability.types";
import { showRefusal } from "@/features/restaurant-availability/_utils/availability.utils";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-clinet";
import type { PlacedOrder } from "@/shared/_types/place-order.types";
import { CartContext } from "@/shared/providers/cart-provider";
import type { CheckoutSchemaType } from "../_schema/checkout.schema";
import { sendOrder } from "../_services/place-order-client.service";
import type {
  PlaceOrderResult,
  PlaceOrderVariables,
  SubmittedDelivery,
} from "../_types/checkout.types";
import {
  buildOrderRequest,
  canOrderSafely,
  clearSubmission,
  finishFailedAttempt,
  getFingerprint,
  getProblem,
  hasEarlierAttempt,
  hasSubmission,
  isAddressProblem,
  isCouponProblem,
  isRefused,
  isSameCart,
  isUnsuccessful,
  lockCheckout,
  markAsSending,
  PlaceOrderError,
  reserveSubmission,
} from "../_utils/place-order.utils";
import { getCouponKey } from "./use-coupon";
import { getQuoteKey } from "./use-delivery-quote";

type PlaceOrderOptions = {
  // Undefined for guests
  userId: string | undefined;
  // The cart as it's saved now, another tab could have changed it
  getLatestItems: () => CartItem[];
  // False when it can't tell if everything ordered is out of the cart
  removeItems: (items: CartItem[]) => boolean;
  // Runs after the cart is cleared, even if checkout was left
  onPlaced?: (order: PlacedOrder, isCartCleared: boolean) => void;
  // Says why a new order would be refused right now
  checkRestaurant?: () => Promise<OrderingRefusal | undefined>;
  // The menu on the screen has old prices
  reloadPrices?: () => void;
};

// One submission from this checkout, and the customer who sent it. Never saved or sent anywhere
type Attempt = { userId: string; variables: PlaceOrderVariables };

const getMutationKey = (userId: string | undefined) => ["place-order", userId];

const getConfirmationPath = (orderId: string) =>
  `/checkout/confirmation/${encodeURIComponent(orderId)}`;

export const placeOrderOptions = (
  client: QueryClient,
  { userId, getLatestItems, removeItems, onPlaced, checkRestaurant, reloadPrices }: PlaceOrderOptions,
) => {
  // The saved key goes away together with the items, so they are removed only once,
  // even when two tabs get the answer. The order is safe by now, so nothing here may fail it
  async function clearCart({ items, isConfirmed }: PlaceOrderVariables, submissionKey: string) {
    if (!userId) return false;
    try {
      return await lockCheckout(userId, () => {
        if (hasSubmission(userId, submissionKey)) {
          const isCleared = removeItems(items);
          clearSubmission(userId, submissionKey, isConfirmed);
          return isCleared;
        }
        return !getLatestItems().some(({ id }) => items.some((item) => item.id === id));
      });
    } catch {
      // The key is still saved, so sending this cart again only returns the same order
      return false;
    }
  }

  return mutationOptions({
    mutationKey: getMutationKey(userId),
    mutationFn: async (variables: PlaceOrderVariables): Promise<PlaceOrderResult> => {
      const { values, items, isConfirmed, blockedBy } = variables;
      const { expectedDeliveryFee, expectedAddressVersion } = variables;
      const { expectedSubtotal, expectedLineTotals, couponCode, expectedDiscount } = variables;
      if (!userId) throw new PlaceOrderError("signedOut");
      if (!canOrderSafely()) throw new PlaceOrderError("unsupported");

      // The same cart with another coupon is another order
      const request = { ...buildOrderRequest(values, items), couponCode };
      const fingerprint = await getFingerprint(request);

      // Only a new order is stopped here. One that was sent before may already be saved,
      // and sending it again is how the customer finds out
      if ((checkRestaurant || blockedBy) && !hasEarlierAttempt(userId, fingerprint)) {
        const refusal = await checkRestaurant?.();
        if (refusal) throw new PlaceOrderError(refusal);
        // Nothing new goes out before the customer has seen the address, its fee and the discount
        if (blockedBy) throw new PlaceOrderError(blockedBy);
      }

      // Saved before sending, so it's still here if the page closes before the answer
      let submission: ReturnType<typeof reserveSubmission> | undefined;
      let sent: { order: PlacedOrder; submissionKey: string };
      try {
        sent = await markAsSending(userId, fingerprint, async () => {
          submission = await lockCheckout(userId, () => {
            // Checked here and not earlier, another tab could have just ordered this cart
            if (!isSameCart(getLatestItems(), items)) throw new PlaceOrderError("cartChanged");
            return reserveSubmission(userId, fingerprint, isConfirmed);
          });
          const { submissionKey } = submission;
          // What was seen is not part of the fingerprint, a new price or address version must not
          // look like a new order
          const order = await sendOrder({
            submissionKey,
            expectedDeliveryFee,
            expectedAddressVersion,
            expectedSubtotal,
            expectedLineTotals,
            expectedDiscount,
            ...request,
          });
          return { order, submissionKey };
        });
      } catch (error) {
        if (submission) {
          const refused = isRefused(error, submission.isRetry);
          // A storage failure must not replace the original error.
          await finishFailedAttempt(userId, fingerprint, submission, refused).catch(() => {});
        }
        throw error;
      }

      // Part of the mutation, so it happens even when nobody is on checkout any more
      return { order: sent.order, isCartCleared: await clearCart(variables, sent.submissionKey) };
    },
    // Offline should fail right away. By default it waits, and could order much later
    networkMode: "always",
    // Only the customer may try again
    retry: false,
    // Here and not in mutate(), because those don't run after the customer leaves the page
    onSuccess: ({ order, isCartCleared }) => {
      try {
        onPlaced?.(order, isCartCleared);
      } catch (error) {
        // The order is saved, so a problem on screen must not look like a failed order
        console.error("Could not show the placed order", error);
      }
    },
    onError: (error) => {
      const problem = getProblem(error);
      showRefusal(client, problem);
      // The address, its area or the price changed since the page was opened
      if (
        isAddressProblem(problem) ||
        problem === "DELIVERY_ADDRESS_CHANGED" ||
        problem === "DELIVERY_FEE_CHANGED"
      ) {
        client.invalidateQueries({ queryKey: ["addresses", userId] });
        // Reset and not only invalidated, so the old fee leaves the screen while the new one loads
        client.resetQueries({ queryKey: getQuoteKey(userId) });
      }
      if (problem === "ORDER_PRICE_CHANGED") reloadPrices?.();
      if (problem === "ORDER_PRICE_CHANGED" || isCouponProblem(problem)) {
        client.resetQueries({ queryKey: getCouponKey(userId) });
      }
    },
  });
};

export function usePlaceOrder(
  userId: string | undefined,
  getLatestItems: () => CartItem[],
  onPlaced?: () => void,
) {
  const t = useTranslations("CheckoutPage");
  const tStatus = useTranslations("OrderStatus");
  const client = useQueryClient();
  const { removeItems } = useContext(CartContext);
  const router = useRouter();
  const session = authClient.useSession();
  // The account can change while an order is on its way, for example in another tab.
  // A refetch keeps the old data, so it doesn't count until it's done, and neither does a failed one
  const isSessionKnown = !session.isPending && !session.isRefetching && !session.error;
  const isOwner = isSessionKnown && !!userId && session.data?.user.id === userId;
  const isOtherAccount = isSessionKnown && !isOwner;
  // Kept in memory only, until we know who is looking
  const [confirmed, setConfirmed] = useState<{ attempt: Attempt; result: PlaceOrderResult }>();
  // The submission this visit may still show. Emptied on leaving, on another account and once
  // it's shown, so the answer to an older one is never picked up
  const activeAttempt = useRef<Attempt>(undefined);

  // Signed out or another account: forget the result, so it doesn't come back later
  if (confirmed && (confirmed.attempt.userId !== userId || isOtherAccount)) {
    setConfirmed(undefined);
  }

  // The same while the answer is still on its way
  useLayoutEffect(() => {
    if (isOtherAccount) activeAttempt.current = undefined;
  }, [isOtherAccount]);

  const showPlaced = useEffectEvent(({ order, isCartCleared }: PlaceOrderResult) => {
    const { id, number, total, status, replayed } = order;

    try {
      // replace, so going back doesn't land on the emptied checkout.
      // If it throws, checkout keeps showing the link and the cart warning, so no message is needed
      router.replace(getConfirmationPath(id));

      // No good news about an old order that didn't work out
      if (isUnsuccessful(status)) {
        if (!isCartCleared) toast.warning(t("placed.checkCart"), { duration: 12_000 });
        return;
      }
      // The new page says the rest
      if (!replayed && isCartCleared) return;

      const description = [
        t("placed.total", { price: Number(total) }),
        // It could have been accepted since the first try
        replayed && t("placed.replayed", { status: tStatus(status) }),
        !isCartCleared && t("placed.checkCart"),
      ];
      toast.success(t("placed.title", { number: String(number) }), {
        description: description.filter(Boolean).join(" "),
        duration: 12_000,
        // On a dark device its own color is almost white, and this site is always light
        classNames: { description: "text-muted-foreground!" },
      });
    } catch (error) {
      console.error("Could not open the placed order", error);
    }
  });

  // Once, and only while the customer who sent it is verified. It stays unshown until then
  useEffect(() => {
    if (!confirmed || !isOwner || confirmed.attempt.userId !== userId) return;
    if (activeAttempt.current !== confirmed.attempt) return;

    activeAttempt.current = undefined;
    showPlaced(confirmed.result);
  }, [confirmed, isOwner, userId]);

  // Next.js hides a page it left instead of removing it, and runs this cleanup then too.
  // A layout effect, so that happens right away, before a late answer can get in
  useLayoutEffect(() => {
    const unsubscribe = client.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;

      // The same variables, not just the same key, which older visits used too
      const attempt = activeAttempt.current;
      if (attempt && event.mutation.state.variables === attempt.variables) {
        setConfirmed({ attempt, result: event.mutation.state.data as PlaceOrderResult });
      }
    });

    return () => {
      unsubscribe();
      activeAttempt.current = undefined;
      setConfirmed(undefined);
    };
  }, [client, userId]);

  const { mutate, reset, error, variables } = useMutation(
    placeOrderOptions(client, {
      userId,
      getLatestItems,
      removeItems,
      onPlaced,
      checkRestaurant: () => getRefusalNow(client),
      // The products come with the page, so this asks the server for them again
      reloadPrices: () => router.refresh(),
    }),
  );
  const mutationKey = getMutationKey(userId);
  // Counts an order that is still being sent from before the page was left and opened again
  const isPending = useIsMutating({ mutationKey }) > 0;
  // Asks the client and not isPending, which is one render late for a fast double click
  const isRunning = () => client.isMutating({ mutationKey }) > 0;
  // What checkout shows in place of the form once an order is confirmed
  function getPlacedOrder() {
    if (!confirmed || confirmed.attempt.userId !== userId || isOtherAccount) return undefined;
    // Nothing about the order until the owner is verified
    if (!isOwner) {
      return {
        isVerified: false as const,
        isCheckFailed: !!session.error && !session.isRefetching,
        // Reads the session again, nothing is sent
        retry: () => void session.refetch(),
      };
    }

    const { order, isCartCleared } = confirmed.result;
    return {
      isVerified: true as const,
      href: getConfirmationPath(order.id),
      status: order.status,
      isCartCleared,
    };
  }

  // Remembers what this visit sends, so only its answer can move the page or show a message
  function send(next: PlaceOrderVariables) {
    if (isRunning()) return;
    activeAttempt.current = userId && !isOtherAccount ? { userId, variables: next } : undefined;
    mutate(next);
  }

  return {
    placeOrder: (values: CheckoutSchemaType, items: CartItem[], delivery?: SubmittedDelivery) =>
      send({ values, items, ...delivery }),
    // Sends the same order again after the warning
    confirmOrder: () => {
      if (variables) send({ ...variables, isConfirmed: true });
    },
    reset: () => {
      if (!isRunning()) reset();
    },
    isPending,
    placed: getPlacedOrder(),
    error,
    sentItems: variables?.items ?? [],
  };
}
