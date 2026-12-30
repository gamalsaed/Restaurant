import type { ReportQuery } from "@/shared/_types/admin-report.types";

// The day is always in the link, so the page and the file can't end up on different days after midnight
export const getReportSearch = ({ date, period }: ReportQuery) => `?date=${date}&period=${period}`;
