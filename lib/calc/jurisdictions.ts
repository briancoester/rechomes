/**
 * Maryland, DC and Virginia transfer and recording taxes.
 * Maryland county table: Gordon Feinblatt "Recordation and Transfer Tax Rates in Maryland Explained", current Oct 2026.
 * Every rate shows on the form and can be typed over, because clerks change rates and title confirms the final numbers.
 */
export type State = "MD" | "DC" | "VA";
export type Juris = {
  key: string; state: State; name: string;
  rec: number | ((p: number) => number);        // recordation tax on the deed, % of price
  xfer: number | ((p: number) => number);       // transfer tax, state + local combined, % of price
  taxRate: number;                              // rough yearly property tax, % of price (estimate only)
  buyerXfer: number; buyerRec: number;          // customary buyer share, %
  mortgageTax: number;                          // recording tax on the loan, % of loan (buyer)
  taxYearEnd: number;                           // month the tax year ends
  note?: string;
};

const md = (name: string, rec: Juris["rec"], local: number | ((p: number) => number), taxRate: number, note?: string): Juris => ({
  key: `MD:${name}`, state: "MD", name, rec,
  xfer: typeof local === "function" ? (p) => 0.5 + local(p) : 0.5 + local,
  taxRate, buyerXfer: 50, buyerRec: 50, mortgageTax: 0, taxYearEnd: 6, note,
});

const montgomeryRec = (p: number) => {      // tiered, applied band by band (approximate)
  const bands: [number, number][] = [[500_000, 0.89], [600_000, 1.35], [750_000, 2.04], [1_000_000, 2.156], [Infinity, 2.27]];
  let prev = 0, tax = 0;
  for (const [cap, r] of bands) { if (p > prev) tax += (Math.min(p, cap) - prev) * r / 100; prev = cap; }
  return p > 0 ? (tax / p) * 100 : 0;
};

export const JURISDICTIONS: Juris[] = [
  md("Allegany", 0.7, 0.5, 1.1), md("Anne Arundel", 0.7, (p) => (p >= 1e6 ? 1.5 : 1.0), 1.0),
  md("Baltimore City", (p) => (p > 1e6 ? 1.15 : 1.0), (p) => (p > 1e6 ? 2.1 : 1.5), 2.5),
  md("Baltimore County", 0.5, 1.5, 1.2), md("Calvert", 1.0, 0, 0.95), md("Caroline", 1.05, 0.5, 1.0), md("Carroll", 1.3, 0, 1.2),
  md("Cecil", 0.82, 0.5, 1.1), md("Charles", 1.4, 0.5, 1.2), md("Dorchester", 1.0, 0.75, 1.1), md("Frederick", 1.4, 0, 1.15),
  md("Garrett", 0.7, 1.0, 1.0), md("Harford", 0.66, 1.0, 1.2), md("Howard", 0.5, 1.25, 1.2), md("Kent", 0.66, 0.5, 1.1),
  md("Montgomery", montgomeryRec, 1.0, 1.1, "Montgomery recordation tax is tiered by price. Buyers who live in the home may skip it on the first $100,000."),
  md("Prince George's", 0.55, 1.4, 1.5), md("Queen Anne's", 0.99, 0.5, 0.95), md("St. Mary's", 0.8, 1.0, 1.0),
  md("Somerset", 0.66, 0, 1.1), md("Talbot", 1.2, 1.0, 0.7), md("Washington", 0.76, 0.5, 1.1), md("Wicomico", 0.7, 0, 1.1), md("Worcester", 0.66, 0.5, 0.9),
  { key: "DC:DC", state: "DC", name: "Washington, DC", rec: (p) => (p >= 400_000 ? 1.45 : 1.1), xfer: (p) => (p >= 400_000 ? 1.45 : 1.1),
    taxRate: 0.85, buyerXfer: 0, buyerRec: 100, mortgageTax: 1.45, taxYearEnd: 9,
    note: "In DC the seller customarily pays the transfer tax and the buyer pays the recordation tax, including on the loan." },
  ...["Fairfax County", "Arlington County", "Loudoun County", "Prince William County", "City of Alexandria", "Other Virginia"].map((n, i): Juris => ({
    key: `VA:${n}`, state: "VA", name: n, rec: 0.3333, xfer: 0.10, taxRate: [1.1, 0.95, 0.85, 1.0, 1.1, 0.9][i],
    buyerXfer: 0, buyerRec: 100, mortgageTax: 0.3333, taxYearEnd: 12,
    note: "In Virginia the buyer customarily pays recordation (state plus local) on the deed and the loan, and the seller pays the grantor's tax. Northern Virginia sellers may owe an added regional fee. Title confirms.",
  })),
];

export const jurisByKey = (k?: string | null) => JURISDICTIONS.find((j) => j.key === k) ?? null;
export const rateAt = (v: number | ((p: number) => number), price: number) => (typeof v === "function" ? v(price) : v);
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const STATE_NAME: Record<State, string> = { MD: "Maryland", DC: "Washington, DC", VA: "Virginia" };
