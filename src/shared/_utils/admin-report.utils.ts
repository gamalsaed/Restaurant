import type { ReportPeriod, ReportQuery, ReportRange } from "../_types/admin-report.types";

// Calendar days only, so the timezone and summer time can't move them
export function getReportRanges(date: string): Record<ReportPeriod, ReportRange> {
  const [year, month, day] = date.split("-").map(Number);
  const toDate = (monthIndex: number, dayOfMonth: number) =>
    new Date(Date.UTC(year, monthIndex, dayOfMonth)).toISOString().slice(0, 10);

  // 0 is Sunday, the first day of the restaurant's week
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();

  return {
    day: { from: date, to: date },
    week: { from: toDate(month - 1, day - weekday), to: toDate(month - 1, day - weekday + 6) },
    // Day 0 is the last day of the month before
    month: { from: toDate(month - 1, 1), to: toDate(month, 0) },
  };
}

// The period right before. It always ends where the chosen one starts
export const getPreviousRange = ({ date, period }: ReportQuery): ReportRange => {
  const { from } = getReportRanges(date)[period];
  const dayBefore = new Date(Date.parse(from) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return getReportRanges(dayBefore)[period];
};

// Every day of the range, also the ones without sales
export function getDays({ from, to }: ReportRange) {
  const days: string[] = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += 24 * 60 * 60 * 1000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

// Object.fromEntries would quietly keep only the last of two values. An array fails the validation
export const getQueryValues = (searchParams: URLSearchParams) =>
  Object.fromEntries(
    [...new Set(searchParams.keys())].map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length > 1 ? values : values[0]];
    }),
  );

// Excel runs a cell that starts with one of these as a formula. A quote before it makes it plain text
const formulaStart = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/;

const toCell = (value: string) => {
  const text = formulaStart.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
};

// The mark at the start tells Excel the file is UTF-8, without it Arabic is unreadable
export const toCsv = (rows: string[][]) =>
  `\uFEFF${rows.map((row) => `${row.map(toCell).join(",")}\r\n`).join("")}`;
