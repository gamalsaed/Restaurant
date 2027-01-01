// A percentage only when there is something to divide by. Nothing else is made up
export function compare(value: number, previous: number | null | undefined) {
  if (previous === undefined) return { change: "noRecords", percent: 0 } as const;
  if (previous === null) return { change: "noAverage", percent: 0 } as const;
  if (previous === 0) return { change: "wasZero", percent: 0 } as const;

  // One decimal is enough, and a change too small for it counts as none
  const percent = Math.round((Math.abs(value - previous) / previous) * 1000) / 10;
  if (percent === 0) return { change: "same", percent } as const;
  return { change: value > previous ? "up" : "down", percent } as const;
}
