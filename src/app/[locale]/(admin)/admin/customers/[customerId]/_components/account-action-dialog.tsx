import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogContent } from "@/components/ui/alert-dialog";
import { useAccountAction } from "@/features/admin-customers/_hooks/use-account-action";
import { CustomerRequestError } from "@/features/admin-customers/_services/admin-customers-client.service";
import type { AccountChange } from "@/features/admin-customers/_types/admin-customers.types";
import {
  canChangeAccount,
  getExpectedAccount,
  isSameAccount,
} from "@/features/admin-customers/_utils/customer.utils";
import { useRouter } from "@/i18n/navigation";
import type {
  AccountActionDialogProps,
  AccountProblem,
  ReviewableAccount,
  ReviewedAccountDialogProps,
} from "../_types/customer-details.types";
import { AccountActionForm } from "./account-action-form";

// 401, 403 and 404 aren't here, the page itself changes for those
function getProblem(error: Error): AccountProblem | undefined {
  if (error.cause === 401 || error.cause === 403 || error.cause === 404) return undefined;
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without an answer, or with a broken one, it may have been saved
  if (!(error instanceof CustomerRequestError)) return "unknown";
  switch (error.code) {
    case "CUSTOMER_HAS_ACTIVE_ORDERS":
      return "activeOrders";
    case "CUSTOMER_CHANGED":
    case "CUSTOMER_INVALID_TRANSITION":
      return "stale";
    case "CUSTOMER_NOT_EDITABLE":
      return "notManageable";
    default:
      return "failed";
  }
}

export function AccountActionDialog({
  userId,
  customer,
  listHref,
  ...props
}: AccountActionDialogProps) {
  const router = useRouter();
  const mutation = useAccountAction(userId, customer.id);

  return (
    <ReviewedAccountDialog
      {...props}
      account={customer}
      mutation={mutation}
      getProblem={getProblem}
      onArchived={() => router.push(listHref)}
    />
  );
}

// Asks before changing a customer's or a driver's account, and never sends it twice
export function ReviewedAccountDialog<Account extends ReviewableAccount>({
  namespace = "Admin.Customers.Details.Actions",
  getCode,
  account,
  mutation,
  getProblem,
  review,
  onReview,
  isOpen,
  setOpen,
  onReload,
  onArchived,
}: ReviewedAccountDialogProps<Account>) {
  const t = useTranslations(namespace);
  const [isReloading, setReloading] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, isSuccess, error, reset } = mutation;

  // Next.js keeps this page when the admin leaves, so make it ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      reset();
      setOpen(false);
    };
  }, [reset, setOpen]);

  const problem = error ? getProblem(error) : undefined;
  // Nothing is sent again before we know what was saved
  const needsCheck = problem === "unknown" || problem === "failed";
  // The server refused it, or a refresh already shows something else than what is being reviewed.
  // Not while saving or after it, our own change would look like someone else's
  const isStale =
    !isPending &&
    !isSuccess &&
    review !== undefined &&
    (problem === "stale" ||
      !isSameAccount(getExpectedAccount(review.reviewed), getExpectedAccount(account)));
  const isUnavailable =
    !isPending && !isSuccess && review && !canChangeAccount(review.action, review.reviewed);
  // After a lost answer the change on screen may be our own, so that message stays
  const shownProblem =
    isStale && !needsCheck ? "stale" : (problem ?? (isUnavailable ? "unavailable" : undefined));

  function confirm(change: AccountChange) {
    // Two quick clicks can both arrive before the button is disabled, and one while the window fades out
    if (isSaving.current || isSuccess) return;
    isSaving.current = true;
    mutate(change, {
      onSuccess: ({ accountStatus }) => {
        setOpen(false);
        const isStillSuspended = change.action === "restore" && accountStatus === "SUSPENDED";
        toast.success(t(`success.${isStillSuspended ? "restoredSuspended" : change.action}`));
        if (change.action === "archive") onArchived();
      },
      onError: ({ cause }) => {
        if (cause !== 404) return;
        // The page is about to show that the customer is gone
        setOpen(false);
        toast.error(t("missing"));
      },
      onSettled: () => {
        isSaving.current = false;
      },
    });
  }

  async function reload() {
    setReloading(true);
    const latest = await onReload();
    setReloading(false);
    // If it failed, the admin can try again
    if (!latest) return;
    reset();
    onReview(latest);
  }

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        // Closing now would look like a cancel, but it may still be saved
        if (!isPending) setOpen(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) reset();
      }}
    >
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)]! grid-cols-1 gap-5 overflow-y-auto p-5 motion-reduce:animate-none sm:max-w-120! sm:p-6">
        {review && (
          <AccountActionForm
            // Another action or a changed account starts with an empty form, so it is confirmed again
            key={`${review.action} ${Object.values(getExpectedAccount(review.reviewed)).join(" ")}`}
            {...review}
            namespace={namespace}
            getCode={getCode}
            error={shownProblem && t(`errors.${shownProblem}`)}
            isPending={isPending}
            isStale={isStale}
            needsCheck={needsCheck}
            isReloading={isReloading}
            onConfirm={confirm}
            onReload={reload}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
