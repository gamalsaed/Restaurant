"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { AvailabilityContext, availabilityOptions } from "../_hooks/use-restaurant-availability";
import { getAvailabilityStatus } from "../_utils/availability.utils";

export function AvailabilityProvider({ children }: { children: React.ReactNode }) {
  const { data, isError, errorUpdateCount, isPaused, refetch } = useQuery(availabilityOptions);
  // Offline before the first answer waits instead of failing. The error count stays during a retry
  const status = getAvailabilityStatus(data, errorUpdateCount > 0 || isPaused);
  const openingTime = data?.isConfigured ? data.openingTime : null;
  const closingTime = data?.isConfigured ? data.closingTime : null;
  const isConfigured = data?.isConfigured;

  const availability = useMemo(
    () => ({
      status,
      isOpen: status === "open",
      isConfigured,
      isLoading: status === "loading",
      isError,
      openingTime,
      closingTime,
      refetch,
    }),
    [status, isConfigured, isError, openingTime, closingTime, refetch],
  );

  return <AvailabilityContext value={availability}>{children}</AvailabilityContext>;
}
