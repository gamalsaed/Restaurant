import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useContext, useLayoutEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useRestaurantAvailability } from "@/features/restaurant-availability/_hooks/use-restaurant-availability";
import { useRouter } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import { reorder } from "../_actions/reorder.actions";
import type { ReorderResult, ReorderReview } from "../_types/reorder.types";
import { findFittingItems } from "../_utils/reorder-cart.utils";

export function useReorder(orderId: string) {
  const t = useTranslations("OrderTrackingPage.reorder");
  const router = useRouter();
  const tNotice = useTranslations("RestaurantAvailability.notice");
  const { status } = useRestaurantAvailability();
  const { addItem, reloadCart, isLoaded } = useContext(CartContext);
  const [review, setReview] = useState<ReorderReview | null>(null);
  const [isOpeningCart, startTransition] = useTransition();
  // State arrives one render late, a fast double click would add everything twice.
  // So the guard and the open review are kept in refs too
  const isBusy = useRef(false);
  const openReview = useRef<ReorderReview | null>(null);
  // Goes up every time the page is left
  const visit = useRef(0);

  // The answer can arrive after the restaurant closed, and its callback remembers the old status
  const latestStatus = useRef(status);
  useLayoutEffect(() => {
    latestStatus.current = status;
  }, [status]);

  function showReview(next: ReorderReview | null) {
    openReview.current = next;
    setReview(next);
  }

  // Next keeps left pages hidden, so without this the dialog would still be waiting there
  useLayoutEffect(
    () => () => {
      visit.current += 1;
      openReview.current = null;
      setReview(null);
    },
    [],
  );

  const { mutate, isPending } = useMutation({
    // Offline should fail right away, not fill the cart later
    networkMode: "always",
    mutationFn: () => reorder(orderId).catch((): ReorderResult => ({ error: "failed" })),
    // Here and not on mutate(), so it also runs after the customer left
    onSettled: () => {
      isBusy.current = false;
    },
  });

  function addAndOpenCart({ result, added }: ReorderReview) {
    added.forEach((index) => addItem(result.items[index]));
    // The button stays busy until the cart opens
    startTransition(() => router.push("/cart"));
  }

  function handleResult(result: ReorderResult) {
    if (result.error !== null) return void toast.error(t(result.error));
    if (result.items.length === 0) return void toast.error(t("unavailable"));
    // Nothing goes into the cart. While it is loading again there is nothing to say
    const now = latestStatus.current;
    if (now !== "open") return void (now !== "loading" && toast.error(tNotice(now)));

    const added = findFittingItems(reloadCart(), result.items);
    if (added.length === 0) return void toast.error(t("cartFull"));

    const isComplete = added.length === result.items.length && result.unavailable.length === 0;
    if (isComplete && !result.priceChanges) addAndOpenCart({ result, added });
    else showReview({ result, added });
  }

  function start() {
    if (isBusy.current || openReview.current || status !== "open") return;
    isBusy.current = true;
    const startedOn = visit.current;

    mutate(undefined, {
      // Nothing is added for a page the customer has left, even if they came back
      onSuccess: (result) => {
        if (visit.current === startedOn) handleResult(result);
      },
    });
  }

  function confirm() {
    const current = openReview.current;
    if (!current || status !== "open") return;

    // Another tab could have changed the cart while the customer was reading
    const added = findFittingItems(reloadCart(), current.result.items);
    const isSame = added.join() === current.added.join();
    if (!isSame && added.length > 0) return showReview({ ...current, added });

    showReview(null);
    if (isSame) addAndOpenCart(current);
    else toast.error(t("cartFull"));
  }

  return {
    start,
    confirm,
    cancel: () => showReview(null),
    review,
    isPending: isPending || isOpeningCart,
    isLoaded,
  };
}
