export const SERVICES = [
  { key: "paint", label: "Paint", desc: "Interior or exterior" },
  { key: "cleanout", label: "Cleanout", desc: "Haul-away and cleanup" },
  { key: "repairs", label: "Repairs", desc: "Fix-ups before you list or rent" },
  { key: "turnover", label: "Turnover", desc: "Get a rental ready for the next tenant" },
  { key: "lender", label: "Lender", desc: "Talk to a loan officer" },
  { key: "title", label: "Title", desc: "Title and settlement help" },
  { key: "rental_help", label: "Rental help", desc: "Listing, screening, leasing" },
] as const;
export type ServiceKey = (typeof SERVICES)[number]["key"];
export const serviceLabel = (k: string) => SERVICES.find((s) => s.key === k)?.label ?? k;
export const isService = (k: unknown): k is ServiceKey => SERVICES.some((s) => s.key === k);

export const STATUS_LABEL: Record<string, string> = {
  new: "Quote requested", quoted: "Quote ready", accepted: "Accepted", scheduled: "Scheduled",
  done: "Done", declined: "Declined", cancelled: "Cancelled",
};
export const OPEN_STATUSES = ["new", "quoted", "accepted", "scheduled"];

export const money = (n: number | string | null | undefined) =>
  n == null || n === "" ? "" : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export type Req = {
  id: string; service: string; note: string | null; status: string; quote_amount: number | string | null;
  quote_note: string | null; created_at: string; file_id: string | null;
};
