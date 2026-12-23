import { jurisByKey, rateAt, round2 } from "./jurisdictions";
import { taxYearRemaining, todayISO, plusDays, type Extra } from "./buyer";

export type SellerIn = {
  seller: string; address: string; closeDate: string; state: "MD" | "DC" | "VA"; juris: string; buyerFirstTime: boolean;
  price: number; payoff1: number; payoff2: number; payoffOther: number; payoffFees: number;
  listPct: number; buyerAgentPct: number; commissionFlat: number; brokerFee: number;
  xferRate: number | null; recRate: number | null; sellerXferShare: number | null; sellerRecShare: number | null;
  assistMode: "pct" | "amt"; assistPct: number; assistAmt: number;
  settlementFee: number; notary: number; certs: number; hoaFees: number; warranty: number; repairs: number; pest: number; staging: number; other: number;
  extras: Extra[];
  annualTax: number; taxIsEstimate: boolean; taxPaid: "paid" | "unpaid"; targetNet: number;
};

export function defaultSeller(over: Partial<SellerIn> = {}): SellerIn {
  return {
    seller: "", address: "", closeDate: plusDays(45), state: "MD", juris: "", buyerFirstTime: false,
    price: 0, payoff1: 0, payoff2: 0, payoffOther: 0, payoffFees: 0,
    listPct: 2.5, buyerAgentPct: 2.5, commissionFlat: 0, brokerFee: 0,
    xferRate: null, recRate: null, sellerXferShare: null, sellerRecShare: null,
    assistMode: "pct", assistPct: 0, assistAmt: 0,
    settlementFee: 0, notary: 75, certs: 150, hoaFees: 0, warranty: 0, repairs: 0, pest: 0, staging: 0, other: 0,
    extras: [], annualTax: 0, taxIsEstimate: true, taxPaid: "paid", targetNet: 0, ...over,
  };
}

export type Line = { label: string; amount: number };
export type SellerOut = ReturnType<typeof calcSeller>;

export function calcSeller(i: SellerIn) {
  const J = jurisByKey(i.juris);
  const price = Math.max(0, i.price);
  const payoffs: Line[] = [
    { label: "First mortgage payoff", amount: i.payoff1 }, { label: "Second mortgage or HELOC payoff", amount: i.payoff2 },
    { label: "Other liens or judgments", amount: i.payoffOther }, { label: "Payoff and release fees", amount: i.payoffFees },
  ].filter((l) => l.amount);
  const payoffTotal = round2(payoffs.reduce((a, b) => a + b.amount, 0));
  const grossEquity = round2(price - payoffTotal);

  const xRate = i.xferRate ?? (J ? rateAt(J.xfer, price) : 0), rRate = i.recRate ?? (J ? rateAt(J.rec, price) : 0);
  const sx = (i.sellerXferShare ?? (J ? 100 - J.buyerXfer : 50)) / 100, sr = (i.sellerRecShare ?? (J ? 100 - J.buyerRec : 50)) / 100;
  // Maryland first-time buyer: state transfer tax falls to 0.25% and the seller pays all of that 0.25%.
  const ftb = J?.state === "MD" && i.buyerFirstTime && i.xferRate === null;
  const xferSeller = round2(ftb ? price * ((Math.max(0, xRate - 0.5)) * sx + 0.25) / 100 : price * xRate * sx / 100);
  const assist = round2(i.assistMode === "pct" ? price * i.assistPct / 100 : i.assistAmt);
  const fmt = (n: number) => n.toFixed(3).replace(/\.?0+$/, "");
  const charges: Line[] = [
    { label: `Listing agent commission (${fmt(i.listPct)}%)`, amount: round2(price * i.listPct / 100) },
    { label: `Buyer's agent commission (${fmt(i.buyerAgentPct)}%)`, amount: round2(price * i.buyerAgentPct / 100) },
    { label: "Flat commission or fee", amount: i.commissionFlat }, { label: "Brokerage transaction fee", amount: i.brokerFee },
    { label: `Transfer tax (your share of ${fmt(xRate)}%)`, amount: xferSeller },
    { label: `Recordation tax (your share of ${fmt(rRate)}%)`, amount: round2(price * rRate * sr / 100) },
    { label: "Seller credit to buyer", amount: assist },
    { label: "Settlement / title services", amount: i.settlementFee }, { label: "Notary", amount: i.notary },
    { label: "HOA or condo certifications", amount: i.certs }, { label: "HOA transfer or capital fees", amount: i.hoaFees },
    { label: "Home warranty", amount: i.warranty }, { label: "Repairs and credits", amount: i.repairs },
    { label: "Pest inspection or treatment", amount: i.pest }, { label: "Staging, cleaning and prep", amount: i.staging },
    { label: "Other", amount: i.other },
    ...i.extras.filter((e) => e.amount).map((e) => ({ label: e.label || "Other", amount: e.amount })),
  ].filter((l) => l.amount);
  const chargeTotal = round2(charges.reduce((a, b) => a + b.amount, 0));

  const share = J ? taxYearRemaining(i.closeDate, J.taxYearEnd) : 0;
  const taxAdj = round2(i.annualTax * share);          // paid: buyer repays seller (credit). unpaid: seller owes buyer the time they owned it (charge).
  const credits: Line[] = [];
  let extraCharge = 0;
  if (i.annualTax) {
    if (i.taxPaid === "paid") credits.push({ label: "Property tax the buyer repays you", amount: taxAdj });
    else extraCharge = round2(i.annualTax * (1 - share));
  }
  const creditTotal = round2(credits.reduce((a, b) => a + b.amount, 0));
  if (extraCharge) charges.push({ label: "Property tax you owe through closing", amount: extraCharge });
  const chargesAll = round2(chargeTotal + extraCharge);
  const net = round2(price - payoffTotal - chargesAll + creditTotal);

  const warnings: string[] = [];
  if (!price) warnings.push("Enter the sale price to see your numbers.");
  if (!J) warnings.push(`Pick the ${i.state === "MD" ? "county" : "city or county"} so transfer and recording taxes are included.`);
  if (price && !payoffTotal) warnings.push("No mortgage payoff entered. If there is a loan, add the payoff amount from your lender.");
  if (price && net < 0) warnings.push("At this price the sale does not cover the payoff and costs.");
  return { J, price, payoffs, payoffTotal, grossEquity, charges, chargeTotal: chargesAll, credits, creditTotal, net, netPct: price ? (net / price) * 100 : 0,
    costPct: price ? (chargesAll / price) * 100 : 0, warnings, xRate, rRate, summary: { net, price } };
}

/** Net proceeds at a different price, for the what-if table. */
export const netAt = (i: SellerIn, price: number) => calcSeller({ ...i, price }).net;

/** The price needed to walk away with a target amount (net rises with price, so a search finds it). */
export function priceForNet(i: SellerIn, target: number): number | null {
  if (!target || target <= 0) return null;
  let lo = 0, hi = Math.max(i.price * 3, 2_000_000);
  if (netAt(i, hi) < target) return null;
  for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (netAt(i, mid) >= target) hi = mid; else lo = mid; }
  return Math.ceil(hi / 100) * 100;
}
