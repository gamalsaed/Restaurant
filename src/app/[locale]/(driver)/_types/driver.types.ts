import type { ReactNode } from "react";

export type DriverFormat = { timeZone: string; currency: string };

// userId is the driver the server checked
export type DriverPageProps = DriverFormat & { userId: string };

export type PageTitleProps = {
  title: string;
  description?: string;
  backHref?: string;
};

export type InfoNoteProps = { title: string; children: ReactNode };

export type DriverProblemProps = { error: Error; onRetry: () => void };
