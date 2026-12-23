/**
 * Starting rates and program rules for the Buyer Acquisition Sheet. This is the ONE place to update.
 * Rates only seed the form; the client or agent can type the lender's real quote.
 *  - conv30: Freddie Mac weekly average, 30-year fixed, released Dec 17, 2026.
 *  - the rest are typical starting points, not published averages.
 */
export const RATES = {
  asOf: "Dec 17, 2026",
  source: "Freddie Mac weekly average for a 30-year fixed loan",
  conv30: 7.15, conv20: 7.0, conv15: 6.45,
  fha30: 6.9, va30: 6.9, usda30: 6.9,
};

export const FHA_UPFRONT = 1.75;          // % of base loan, can be financed
export const USDA_UPFRONT = 1.0;          // % guarantee fee, can be financed
export const USDA_ANNUAL = 0.35;          // % per year
export const FHA_LIMIT_SPLIT = 726_200;   // annual MIP tiers split at this base loan
export const LOAN_LIMIT_CEILING = 1_249_125; // 2026 high-cost ceiling (DC area is high-cost)

export type Loan = "conv" | "fha" | "va" | "usda" | "cash";
export const LOAN_LABEL: Record<Loan, string> = { conv: "Conventional", fha: "FHA", va: "VA", usda: "USDA", cash: "Cash (no loan)" };

export const startingRate = (loan: Loan, term: number) =>
  loan === "conv" ? (term <= 15 ? RATES.conv15 : term <= 20 ? RATES.conv20 : RATES.conv30)
  : loan === "fha" ? RATES.fha30 : loan === "va" ? RATES.va30 : loan === "usda" ? RATES.usda30 : 0;

export const MIN_DOWN: Record<Loan, number> = { conv: 3, fha: 3.5, va: 0, usda: 0, cash: 100 };

/** Credit tiers (used for the PMI estimate and program checks). */
export const CREDIT = [
  ["760", "760 or higher"], ["720", "720 – 759"], ["680", "680 – 719"], ["640", "640 – 679"], ["620", "620 – 639"], ["low", "Below 620"],
] as const;
export type Credit = typeof CREDIT[number][0];

/** Estimated monthly private mortgage insurance, % of loan per year, by LTV band and credit tier. */
const PMI: Record<string, number[]> = {   // [760,720,680,640,620]
  "85": [0.19, 0.26, 0.38, 0.59, 0.80],
  "90": [0.23, 0.32, 0.55, 0.83, 1.00],
  "95": [0.38, 0.52, 0.82, 1.18, 1.35],
  "97": [0.52, 0.69, 1.05, 1.40, 1.60],
};
export function pmiRate(ltv: number, credit: Credit): number {
  if (ltv <= 80) return 0;
  const band = ltv <= 85 ? "85" : ltv <= 90 ? "90" : ltv <= 95 ? "95" : "97";
  const idx = { "760": 0, "720": 1, "680": 2, "640": 3, "620": 4, low: 4 }[credit];
  return PMI[band][idx];
}

export function fhaAnnualMip(base: number, ltv: number, term: number): { rate: number; years: string } {
  const big = base > FHA_LIMIT_SPLIT;
  let rate: number;
  if (term <= 15) rate = big ? (ltv <= 78 ? 0.15 : ltv <= 90 ? 0.40 : 0.65) : (ltv <= 90 ? 0.15 : 0.40);
  else rate = big ? (ltv <= 95 ? 0.70 : 0.75) : (ltv <= 95 ? 0.50 : 0.55);
  return { rate, years: ltv > 90 ? "for the life of the loan" : "for 11 years" };
}

export function vaFundingFee(downPct: number, firstUse: boolean, exempt: boolean): number {
  if (exempt) return 0;
  if (downPct >= 10) return 1.25;
  if (downPct >= 5) return 1.5;
  return firstUse ? 2.15 : 3.3;
}

/** Seller-paid costs the loan type allows, as a % of price. */
export function concessionLimit(loan: Loan, ltv: number): number {
  if (loan === "fha" || loan === "usda") return 6;
  if (loan === "va") return 4;
  if (loan === "cash") return 100;
  return ltv > 90 ? 3 : ltv > 75 ? 6 : 9;
}
