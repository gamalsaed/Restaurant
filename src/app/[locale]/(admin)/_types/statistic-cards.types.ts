import type { LucideIcon } from "lucide-react";

export type StatisticCard = {
  label: string;
  // undefined until it loads
  value: number | undefined;
  // Shown once there is a value
  note: string | undefined;
  Icon: LucideIcon;
  tone: "red" | "green" | "blue" | "gray";
};

export type StatisticCardsProps = {
  // Names the whole group for screen readers
  label: string;
  cards: StatisticCard[];
  isError: boolean;
};
