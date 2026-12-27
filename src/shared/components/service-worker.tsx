"use client";

import { useEffect } from "react";

// Starts public/sw.js, which shows the offline page when there is no internet
export function ServiceWorker() {
    useEffect(() => {
        // Not while developing, so the browser never keeps an old style
        if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

        navigator.serviceWorker.register("/sw.js").catch(console.error);
    }, []);

    return null;
}
