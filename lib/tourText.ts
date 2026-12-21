/** Dates and wording for home tour blocks. No database here, so emails and pages can both use it. */
const TZ = "America/New_York";
const DAY = 86_400_000;

export const PARTS = {
  morning: { label: "Morning", time: "9am to 12pm" },
  afternoon: { label: "Afternoon", time: "12pm to 4pm" },
  evening: { label: "Evening", time: "4pm to 7pm" },
  all_day: { label: "All day", time: "9am to 5pm" },
} as const;
export type Part = keyof typeof PARTS;
export const isPart = (p: unknown): p is Part => typeof p === "string" && p in PARTS;

/** Today in Eastern time, as YYYY-MM-DD. */
export const todayET = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
/** The next 14 days a client can pick from, starting tomorrow. */
export const tourDays = () => Array.from({ length: 14 }, (_, i) => addDays(todayET(), i + 1));
export const dayLabel = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
export const dayShort = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
export const blockText = (day: string, part: Part) => `${dayShort(day)}, ${PARTS[part].label.toLowerCase()} (${PARTS[part].time})`;

