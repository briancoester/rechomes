export type SheetVersion = {
  id: string; sheet_id: string; version_no: number; name: string; summary: any; note: string | null; saved_by_name: string | null; saved_at: string;
};
/** "Dec 22, 2026, 11:58 PM" in Eastern time. */
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
export const keyOf = (kind: "buyer" | "seller") => (kind === "buyer" ? { label: "Cash at settlement", field: "cash" } : { label: "Estimated net", field: "net" });
