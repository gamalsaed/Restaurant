"use client";

import { createContext, useEffect, useState } from "react";
import type { DiscountProviderProps } from "@/app/[locale]/(customer)/products/_types/product.types";

// setTimeout can't wait longer than this (about 24 days)
const longestWait = 2 ** 31 - 1;

// The time the prices are counted at
export const DiscountContext = createContext(0);

// Changes the prices in the browser when a discount starts or ends, without asking the server
export function DiscountProvider({ serverTime, changes, children }: DiscountProviderProps) {
    // Starts with the server's time, so the first page matches what the server sent
    const [now, setNow] = useState(serverTime);

    useEffect(() => {
        const nextChange = changes.find((time) => time > now);
        if (nextChange === undefined) return;

        // A far date is waited in parts: each part sets the time, and that starts the next one
        const wait = Math.min(nextChange - Date.now(), longestWait);
        const timer = setTimeout(() => setNow(Date.now()), wait);
        return () => clearTimeout(timer);
    }, [changes, now]);

    return <DiscountContext value={now}>{children}</DiscountContext>;
}
