type Hours = {
  automaticHours: boolean;
  isOpen: boolean;
  openingTime: string | null;
  closingTime: string | null;
  timezone: string;
};

export function acceptsOrders(settings: Hours, now = new Date()) {
  const { isOpen, automaticHours, openingTime, closingTime, timezone } = settings;
  if (!isOpen || !automaticHours) return isOpen;
  if (!openingTime || !closingTime || openingTime === closingTime) return false;
  const format = (timeZone: string) => new Intl.DateTimeFormat("en-GB", {
    timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit",
  }).format(now);
  let time: string;
  try {
    time = format(timezone);
  } catch {
    time = format("Africa/Cairo");
  }
  return openingTime < closingTime
    ? time >= openingTime && time < closingTime
    : time >= openingTime || time < closingTime;
}
