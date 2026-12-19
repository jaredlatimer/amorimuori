export interface ScheduleDefaults {
  service_start: string;
  last_pickup: string;
  order_close_time: string;
  nightly_pool: number;
}

export function todayET() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

export function getUpcomingFridays(n = 16): string[] {
  const results: string[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const daysUntilFriday = (5 - day + 7) % 7;
  d.setDate(d.getDate() + (daysUntilFriday === 0 ? 0 : daysUntilFriday));
  for (let i = 0; i < n; i++) {
    results.push(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() + 7);
  }
  return results;
}

/** Eastern Time UTC offset ("-04:00" in summer, "-05:00" in winter) on a given YYYY-MM-DD. */
export function etOffset(ymd: string): string {
  const noonUtc = new Date(ymd + "T12:00:00Z");
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" })
    .formatToParts(noonUtc)
    .find((p) => p.type === "timeZoneName")?.value; // e.g. "GMT-5"
  const hours = Number(name?.replace("GMT", "") || -5);
  return `-${String(Math.abs(hours)).padStart(2, "0")}:00`;
}

/** Ordering opens two days before the service date at 10 AM ET (Wednesday for a Friday, Sunday for a Tuesday). */
export function makeOrderOpenAt(serviceDate: string): string {
  const d = new Date(serviceDate + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 2);
  const ymd = d.toISOString().slice(0, 10);
  return `${ymd}T10:00:00${etOffset(ymd)}`;
}

export function makeOrderCloseAt(serviceDate: string, settings: Pick<ScheduleDefaults, "order_close_time">): string {
  const t = settings.order_close_time.slice(0, 5);
  return `${serviceDate}T${t}:00${etOffset(serviceDate)}`;
}

