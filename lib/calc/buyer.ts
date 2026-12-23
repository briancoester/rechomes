import { Loan, Credit, startingRate, MIN_DOWN, pmiRate, fhaAnnualMip, vaFundingFee, concessionLimit, FHA_UPFRONT, USDA_UPFRONT, USDA_ANNUAL, LOAN_LIMIT_CEILING } from "./rates";
import { jurisByKey, rateAt, round2 } from "./jurisdictions";

export type Extra = { label: string; amount: number };
export type BuyerIn = {
  buyer: string; address: string; closeDate: string; state: "MD" | "DC" | "VA"; juris: string; firstTime: boolean;
  price: number; annualTax: number; taxIsEstimate: boolean; hoaMonthly: number; hoaCapital: number;
  loan: Loan; term: number; rate: number; rateEdited: boolean; credit: Credit;
  downMode: "pct" | "amt"; downPct: number; downAmt: number; financeUpfront: boolean; vaFirstUse: boolean; vaExempt: boolean; pmiOverride: number | null;
  points: number; origination: number; appraisal: number; creditReport: number; docPrep: number; underwriting: number; processing: number;
  flood: number; taxService: number; courier: number; wire: number;
  ownerTitle: number | null; lenderTitle: number | null; settlementFee: number; survey: number;
  xferRate: number | null; recRate: number | null; buyerXferShare: number | null; buyerRecShare: number | null; mortTaxRate: number | null; deedFee: number; mortFee: number;
  notary: number; inspection: number; pest: number; radon: number; water: number; septic: number; attorney: number; warranty: number; moveIn: number;
  extras: Extra[];
  insIsEstimate?: boolean; insuranceYear: number; insuranceEscrowMonths: number; taxEscrowMonths: number; miEscrowMonths: number; sellerPaidTaxes: boolean;
  assistMode: "pct" | "amt"; assistPct: number; assistAmt: number; dpa: number; earnest: number;
};

export const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
export const plusDays = (d: number) => new Date(Date.now() + d * 864e5).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export function defaultBuyer(over: Partial<BuyerIn> = {}): BuyerIn {
  const base: BuyerIn = {
    buyer: "", address: "", closeDate: plusDays(45), state: "MD", juris: "", firstTime: false,
    price: 0, annualTax: 0, taxIsEstimate: true, hoaMonthly: 0, hoaCapital: 0,
    loan: "conv", term: 30, rate: startingRate("conv", 30), rateEdited: false, credit: "720",
    downMode: "pct", downPct: 5, downAmt: 0, financeUpfront: true, vaFirstUse: true, vaExempt: false, pmiOverride: null,
    points: 0, origination: 0, appraisal: 600, creditReport: 25, docPrep: 200, underwriting: 0, processing: 0,
    flood: 25, taxService: 125, courier: 0, wire: 0,
    ownerTitle: null, lenderTitle: null, settlementFee: 0, survey: 0,
    xferRate: null, recRate: null, buyerXferShare: null, buyerRecShare: null, mortTaxRate: null, deedFee: 60, mortFee: 60,
    notary: 35, inspection: 0, pest: 0, radon: 0, water: 0, septic: 0, attorney: 0, warranty: 0, moveIn: 0,
    extras: [],
    insuranceYear: 0, insuranceEscrowMonths: 2, taxEscrowMonths: 3, miEscrowMonths: 2, sellerPaidTaxes: true,
    assistMode: "pct", assistPct: 0, assistAmt: 0, dpa: 0, earnest: 5000,
  };
  return { ...base, ...over };
}

export const monthlyPI = (loan: number, ratePct: number, years: number) => {
  const n = years * 12, r = ratePct / 1200;
  if (loan <= 0) return 0;
  return r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
};

/** Owner and lender title policy estimates, fitted to the office's Bright MLS closing-cost sheets. Title's quote controls. */
export const estOwnerTitle = (price: number) => (price > 0 ? round2(126 + price * 0.00375) : 0);
export const estLenderTitle = (price: number, loan: number) => (price > 0 && loan > 0 ? round2(107 + price * 0.00265) : 0);

const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();
export function ymd(s: string) { const [y, m, d] = (s || todayISO()).split("-").map(Number); return { y, m, d }; }

/** Share of the yearly tax from the settlement date to the end of the tax year. */
export function taxYearRemaining(settle: string, endMonth: number): number {
  const { y, m, d } = ymd(settle);
  let end = Date.UTC(y, endMonth, 0);
  const s = Date.UTC(y, m - 1, d);
  if (s > end) end = Date.UTC(y + 1, endMonth, 0);
  return Math.min(1, ((end - s) / 864e5 + 1) / 365);
}

export type Line = { label: string; amount: number; poc?: boolean; note?: string };
export type BuyerOut = ReturnType<typeof calcBuyer>;

export function calcBuyer(i: BuyerIn) {
  const J = jurisByKey(i.juris);
  const price = Math.max(0, i.price);
  const cash = i.loan === "cash";
  const down = cash ? price : Math.min(price, i.downMode === "pct" ? price * i.downPct / 100 : i.downAmt);
  const downPct = price ? (down / price) * 100 : 0;
  const base = cash ? 0 : Math.max(0, price - down);
  const ltv = price ? (base / price) * 100 : 0;

  // Mortgage insurance and program fees
  let upfrontRate = 0, upfrontLabel = "", annualRate = 0, miKind = "", miNote = "";
  if (i.loan === "fha") { upfrontRate = FHA_UPFRONT; upfrontLabel = "FHA upfront mortgage insurance"; const m = fhaAnnualMip(base, ltv, i.term); annualRate = m.rate; miKind = "FHA mortgage insurance"; miNote = `${m.rate.toFixed(2)}% a year, ${m.years}`; }
  else if (i.loan === "va") { upfrontRate = vaFundingFee(downPct, i.vaFirstUse, i.vaExempt); upfrontLabel = "VA funding fee"; miKind = "No monthly mortgage insurance"; }
  else if (i.loan === "usda") { upfrontRate = USDA_UPFRONT; upfrontLabel = "USDA guarantee fee"; annualRate = USDA_ANNUAL; miKind = "USDA annual fee"; miNote = `${USDA_ANNUAL}% a year`; }
  else if (i.loan === "conv") { annualRate = i.pmiOverride ?? pmiRate(ltv, i.credit); miKind = annualRate ? "Private mortgage insurance (PMI)" : "No mortgage insurance"; miNote = annualRate ? `About ${annualRate.toFixed(2)}% a year. It can come off once you owe 80% of the value.` : ""; }
  const upfront = round2(base * upfrontRate / 100);
  const financed = i.financeUpfront ? upfront : 0;
  const total = base + financed;
  const monthlyMI = round2((i.loan === "conv" || i.loan === "fha") ? base * annualRate / 1200 : i.loan === "usda" ? total * annualRate / 1200 : 0);
  const pi = round2(monthlyPI(total, i.rate, i.term));
  const monthlyTax = round2(i.annualTax / 12), monthlyIns = round2(i.insuranceYear / 12), monthlyHoa = round2(i.hoaMonthly);
  const monthlyTotal = round2(pi + monthlyTax + monthlyIns + monthlyMI + monthlyHoa);

  // Closing costs, in the same groups as the Bright MLS sheet
  const lender: Line[] = [
    { label: `Discount points (${i.points}%)`, amount: round2(total * i.points / 100) },
    { label: `Origination fee (${i.origination}%)`, amount: round2(total * i.origination / 100) },
    { label: "Appraisal", amount: i.appraisal, poc: true, note: "paid before closing" },
    { label: "Credit report", amount: i.creditReport }, { label: "Document preparation", amount: i.docPrep },
    { label: "Underwriting", amount: i.underwriting }, { label: "Processing", amount: i.processing },
    { label: "Flood certification", amount: i.flood }, { label: "Tax service", amount: i.taxService },
    { label: "Courier", amount: i.courier }, { label: "Wire", amount: i.wire },
  ];
  if (upfront && !i.financeUpfront) lender.push({ label: upfrontLabel, amount: upfront });
  if (upfront && i.financeUpfront) lender.push({ label: `${upfrontLabel} (added to your loan)`, amount: upfront, note: "financed" });
  const ownerT = i.ownerTitle ?? estOwnerTitle(price), lenderT = cash ? 0 : (i.lenderTitle ?? estLenderTitle(price, total));
  const title: Line[] = [
    { label: "Owner's title insurance", amount: ownerT }, { label: "Lender's title insurance", amount: lenderT },
    { label: "Settlement / title services", amount: i.settlementFee }, { label: "Survey", amount: i.survey },
  ];
  const xRate = i.xferRate ?? (J ? rateAt(J.xfer, price) : 0), rRate = i.recRate ?? (J ? rateAt(J.rec, price) : 0);
  const mRate = i.mortTaxRate ?? (J ? J.mortgageTax : 0);
  const bx = (i.buyerXferShare ?? J?.buyerXfer ?? 50) / 100, br = (i.buyerRecShare ?? J?.buyerRec ?? 50) / 100;
  // Maryland first-time buyers: the state transfer tax drops to 0.25% and the seller pays it, so the buyer's share is the local part only.
  const ftb = J?.state === "MD" && i.firstTime && i.xferRate === null;
  const xferBuyer = round2(price * ((ftb ? Math.max(0, xRate - 0.5) : xRate) * bx) / 100);
  const gov: Line[] = [
    { label: `Transfer tax (your share of ${xRate.toFixed(3).replace(/\.?0+$/, "")}%)`, amount: xferBuyer },
    { label: `Recordation tax (your share of ${rRate.toFixed(3).replace(/\.?0+$/, "")}%)`, amount: round2(price * rRate * br / 100) },
    { label: "Recording tax on the loan", amount: cash ? 0 : round2(total * mRate / 100) },
    { label: "Deed recording fee", amount: i.deedFee }, { label: "Mortgage recording fee", amount: cash ? 0 : i.mortFee },
  ];
  const other: Line[] = [
    { label: "Notary", amount: i.notary },
    { label: "Home inspection", amount: i.inspection, poc: true, note: "paid before closing" }, { label: "Termite / pest inspection", amount: i.pest, poc: true, note: "paid before closing" },
    { label: "Radon inspection", amount: i.radon, poc: true, note: "paid before closing" }, { label: "Water test", amount: i.water, poc: true, note: "paid before closing" },
    { label: "Septic inspection", amount: i.septic, poc: true, note: "paid before closing" },
    { label: "Attorney", amount: i.attorney }, { label: "Home warranty", amount: i.warranty },
    { label: "HOA capital contribution", amount: i.hoaCapital }, { label: "Condo move-in fee", amount: i.moveIn },
    ...i.extras.filter((e) => e.amount).map((e) => ({ label: e.label || "Other", amount: e.amount })),
  ];
  const sum = (l: Line[]) => round2(l.reduce((a, b) => a + (b.amount || 0), 0));
  const keep = (l: Line[]) => l.filter((x) => x.amount);
  const groups = [
    { key: "lender", title: "Lender and loan costs", lines: keep(lender), total: sum(lender) },
    { key: "title", title: "Title and settlement", lines: keep(title), total: sum(title) },
    { key: "gov", title: "Taxes and recording", lines: keep(gov), total: sum(gov) },
    { key: "other", title: "Inspections and other", lines: keep(other), total: sum(other) },
  ];
  const closingTotal = round2(groups.reduce((a, g) => a + g.total, 0));
  const poc = round2([...lender, ...other].filter((l) => l.poc).reduce((a, b) => a + b.amount, 0));

  // Prepaids, escrows, reimbursements
  const { y, m, d } = ymd(i.closeDate);
  const days = daysInMonth(y, m) - d + 1;
  const interestDays = round2(total * (i.rate / 100) / 365 * days);
  const prepaids: Line[] = keep([
    { label: `Loan interest to the end of the month (${days} days)`, amount: cash ? 0 : interestDays },
    { label: "Homeowner's insurance, first year", amount: i.insuranceYear },
  ]);
  const prepaidTotal = sum(prepaids);
  const escrows: Line[] = keep(cash ? [] : [
    { label: `Property tax (${i.taxEscrowMonths} months)`, amount: round2(monthlyTax * i.taxEscrowMonths) },
    { label: `Homeowner's insurance (${i.insuranceEscrowMonths} months)`, amount: round2(monthlyIns * i.insuranceEscrowMonths) },
    { label: `Mortgage insurance (${i.miEscrowMonths} months)`, amount: round2(monthlyMI * i.miEscrowMonths) },
  ]);
  const escrowTotal = sum(escrows);
  const share = J ? taxYearRemaining(i.closeDate, J.taxYearEnd) : 0;
  const reimb: Line[] = keep([
    { label: "Property tax the seller already paid", amount: i.sellerPaidTaxes ? round2(i.annualTax * share) : 0 },
    { label: "HOA dues for the rest of the month", amount: round2(i.hoaMonthly * days / daysInMonth(y, m)) },
  ]);
  const reimbTotal = sum(reimb);

  const acquisition = round2(price + closingTotal + prepaidTotal + escrowTotal + reimbTotal);
  const assistAsked = i.assistMode === "pct" ? price * i.assistPct / 100 : i.assistAmt;
  const assistRoom = closingTotal + prepaidTotal + escrowTotal;
  const assist = round2(Math.min(assistAsked, assistRoom));
  const cashToPurchase = round2(acquisition - total - assist - i.dpa);
  const cashAtSettlement = round2(cashToPurchase - i.earnest - poc);

  const warnings: string[] = [];
  if (!J) warnings.push(`Pick the ${i.state === "MD" ? "county" : "city or county"} so transfer and recording taxes are included.`);
  if (!price) warnings.push("Enter the purchase price to see your numbers.");
  if (!cash && price) {
    const min = i.loan === "fha" && i.credit === "low" ? 10 : MIN_DOWN[i.loan];
    if (downPct + 0.001 < min) warnings.push(`${i.loan === "conv" ? "Conventional" : i.loan.toUpperCase()} loans usually need at least ${min}% down. This sheet has ${downPct.toFixed(1)}%.`);
    if (i.loan === "conv" && i.credit === "low") warnings.push("Conventional loans usually need a credit score of 620 or higher. FHA may fit better.");
    if (base > LOAN_LIMIT_CEILING) warnings.push("This loan is above the 2026 limit for standard programs, so jumbo terms and rates will apply.");
    const lim = concessionLimit(i.loan, ltv);
    if (assistAsked > price * lim / 100 + 1) warnings.push(`Seller-paid costs are capped at ${lim}% of the price (${money0(price * lim / 100)}) for this loan.`);
    if (assistAsked > assistRoom + 1) warnings.push(`The seller credit can only cover actual closing costs, so ${money0(assist)} is applied.`);
    if (i.loan === "conv" && ltv > 80 && !i.pmiOverride) warnings.push("PMI is estimated from your credit and down payment. Your lender will quote the exact amount.");
  }
  const rateNow = i.rate;
  return {
    J, price, down, downPct, base, ltv, upfront, upfrontLabel, financed, total, miKind, miNote, annualRate, monthlyMI,
    pi, monthlyTax, monthlyIns, monthlyHoa, monthlyTotal, groups, closingTotal, poc, prepaids, prepaidTotal, escrows, escrowTotal,
    reimb, reimbTotal, acquisition, assistAsked, assist, dpa: i.dpa, cashToPurchase, earnest: i.earnest, cashAtSettlement, warnings, rateNow, xRate, rRate,
    summary: { cash: cashAtSettlement, monthly: monthlyTotal, loan: total, price },
  };
}
export const money0 = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
