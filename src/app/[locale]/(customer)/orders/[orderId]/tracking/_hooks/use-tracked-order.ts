import { useQuery } from "@tanstack/react-query";
import type {
  CustomerOrderDetails,
  CustomerOrderDetailsResponse,
} from "@/shared/_types/customer-order.types";

// Signed out, blocked or not their order
const isAccessError = (error: Error | null) => [401, 403, 404].includes(Number(error?.cause));

// Nothing more can happen to these. A closed failure can't be reassigned either
const isFinished = ({ status, stateDetails }: CustomerOrderDetails) =>
  status === "DELIVERED" ||
  status === "REJECTED" ||
  status === "CANCELLED" ||
  stateDetails?.state === "FAILURE_CLOSED";

async function fetchOrder(orderId: string, signal: AbortSignal) {
  const url = `/api/orders/${encodeURIComponent(orderId)}`;
  const response = await fetch(url, { cache: "no-store", signal });
  // The status is enough, the server's own text stays out of the page
  if (!response.ok) throw new Error("Failed to load the order", { cause: response.status });
  return ((await response.json()) as CustomerOrderDetailsResponse).data;
}

export function useTrackedOrder(customerId: string, initialOrder: CustomerOrderDetails) {
  const { id } = initialOrder;
  const { data, error } = useQuery({
    // The customer is only there so two accounts on one browser never share data
    queryKey: ["order-tracking", customerId, id],
    queryFn: ({ signal }) => fetchOrder(id, signal),
    initialData: initialOrder,
    // Judged from the latest answer. Once false, every kind of refresh stops
    enabled: ({ state }) =>
      !isAccessError(state.error) && !(state.data && isFinished(state.data)),
    refetchInterval: 10 * 1000,
    // Nothing in a hidden tab, but right away when it's seen again or the network is back
    refetchIntervalInBackground: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    // Dropped when the page is left, so no old order or error waits for the next visit
    gcTime: 0,
    // Trying again won't help a 401, 403 or 404
    retry: (failures, error) => failures < 1 && !(Number(error.cause) < 500),
  });

  return { order: data, isDenied: isAccessError(error) };
}
