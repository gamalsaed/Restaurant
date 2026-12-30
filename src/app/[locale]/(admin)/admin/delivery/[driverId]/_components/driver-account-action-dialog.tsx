import { useDriverAccountAction } from "@/features/admin-drivers/_hooks/use-driver-account-action";
import { DriverManageError } from "@/features/admin-drivers/_services/admin-drivers-client.service";
import { useRouter } from "@/i18n/navigation";
import { getDriverCode } from "../../../orders/[orderId]/_utils/driver-dialog.utils";
import { ReviewedAccountDialog } from "../../../customers/[customerId]/_components/account-action-dialog";
import type { AccountProblem } from "../../../customers/[customerId]/_types/customer-details.types";
import type { DriverAccountActionDialogProps } from "../_types/driver-details.types";

// 401, 403 and 404 aren't here, the page itself changes for those
function getProblem(error: Error): AccountProblem | undefined {
  if (error.cause === 401 || error.cause === 403 || error.cause === 404) return undefined;
  if (error.cause === 400 || error.cause === 415) return "invalid";
  // Without an answer, or with a broken one, it may have been saved
  if (!(error instanceof DriverManageError)) return "unknown";
  switch (error.code) {
    case "DRIVER_HAS_ACTIVE_DELIVERY":
      return "activeOrders";
    case "DRIVER_CHANGED":
    case "DRIVER_INVALID_TRANSITION":
      return "stale";
    case "DRIVER_NOT_MANAGEABLE":
      return "notManageable";
    default:
      return "failed";
  }
}

// The customers' confirmation window, with the drivers' texts and requests
export function DriverAccountActionDialog({
  userId,
  driver,
  listHref,
  ...props
}: DriverAccountActionDialogProps) {
  const router = useRouter();
  const mutation = useDriverAccountAction(userId, driver.id);

  return (
    <ReviewedAccountDialog
      {...props}
      namespace="Admin.Drivers.Details.Actions"
      getCode={getDriverCode}
      account={driver}
      mutation={mutation}
      getProblem={getProblem}
      onArchived={() => router.push(listHref)}
    />
  );
}
