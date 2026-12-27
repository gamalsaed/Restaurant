import type { ReactNode } from "react";

export type StatusPageProps = {
    title: string;
    description: string;
    // The button
    children: ReactNode;
};
