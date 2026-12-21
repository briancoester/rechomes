/** Plain-language terms of an offer, shared by the seller's email, the seller's portal and the office view. */
export type OfferRow = {
  id: string; received_on: string; buyer_name: string | null; buyer_agent: string | null; amount: number; financing: string | null;
  emd: number | null; emd_due_days: number | null; closing_date: string | null; inspection_days: number | null; financing_days: number | null;
  appraisal_contingency: boolean | null; sale_contingency: boolean | null; seller_concessions: number | null; expires_at: string | null; status: string;
};
export const OFFER_STATUS: Record<string, string> = { received: "Received", countered: "Countered", accepted: "Accepted", rejected: "Rejected", withdrawn: "Withdrawn", expired: "Expired" };
export const usd = (n: number | string | null | undefined) => (n === null || n === undefined || n === "" ? "" : "$" + Math.round(Number(n)).toLocaleString("en-US"));
export const offerDay = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "");
const yn = (v: boolean | null) => (v === null || v === undefined ? "" : v ? "Yes" : "No");

export function offerFacts(o: OfferRow): [string, string][] {
  const rows: [string, string][] = [
    ["Offer amount", usd(o.amount)],
    ["Received", offerDay(o.received_on)],
    ["Buyer", o.buyer_name ?? ""],
    ["Buyer's agent", o.buyer_agent ?? ""],
    ["Closing date", offerDay(o.closing_date)],
    ["Financing", o.financing ?? ""],
    ["Earnest money deposit", o.emd !== null && o.emd !== undefined ? `${usd(o.emd)}${o.emd_due_days ? `, due within ${o.emd_due_days} days` : ""}` : ""],
    ["Inspection period", o.inspection_days !== null && o.inspection_days !== undefined ? `${o.inspection_days} days` : ""],
    ["Financing contingency", o.financing_days !== null && o.financing_days !== undefined ? `${o.financing_days} days` : ""],
    ["Appraisal contingency", yn(o.appraisal_contingency)],
    ["Home-sale contingency", yn(o.sale_contingency)],
    ["Seller concessions", usd(o.seller_concessions)],
    ["Offer expires", o.expires_at ? new Date(o.expires_at).toLocaleString("en-US", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET" : ""],
  ];
  return rows.filter(([, v]) => v);
}
