import { calcBuyer, defaultBuyer, type BuyerIn } from "./buyer";
import { calcSeller, defaultSeller, type SellerIn } from "./seller";
import { usd } from "./format";
import { LOAN_LABEL } from "./rates";

/** Re-runs the calculation on the server and returns what the email shows. The numbers never come from the browser. */
export function sheetForEmail(kind: "buyer" | "seller", raw: any) {
  const clean = (d: any) => ({ ...d, extras: Array.isArray(d.extras) ? d.extras.filter((x: any) => x && typeof x === "object") : [] });
  if (kind === "buyer") {
    const i = clean({ ...defaultBuyer(), ...raw }) as BuyerIn; const o = calcBuyer(i);
    const facts: [string, string][] = [
      ["Purchase price", usd(o.price, false)],
      ["Loan", `${LOAN_LABEL[i.loan] ?? i.loan}${i.loan === "cash" ? "" : ` · ${i.term}-year · ${i.rate}%`}`],
      ["Cash needed at settlement", usd(o.cashAtSettlement, false)],
      ["Estimated monthly payment", usd(o.monthlyTotal, false)],
    ];
    const items = [
      `Down payment: ${usd(o.down, false)}`,
      ...o.groups.filter((g) => g.total).map((g) => `${g.title}: ${usd(g.total, false)}`),
      ...(o.prepaidTotal ? [`Prepaid items: ${usd(o.prepaidTotal, false)}`] : []),
      ...(o.escrowTotal ? [`Lender escrow deposits: ${usd(o.escrowTotal, false)}`] : []),
      ...(o.earnest ? [`Less earnest money already paid: -${usd(o.earnest, false)}`] : []),
    ];
    return { i, summary: { ...o.summary, address: String(i.address ?? "").trim(), tax: i.annualTax, hoa: i.hoaMonthly, loanType: i.loan, downPct: i.downPct, rate: i.rate },
      facts, listTitle: "Where the cash goes", items, headline: "Your acquisition sheet", badge: { label: "Cash needed at settlement", value: usd(o.cashAtSettlement, false) }, key: `${usd(o.cashAtSettlement, false)} to close`, price: o.price, location: i.address };
  }
  const i = clean({ ...defaultSeller(), ...raw }) as SellerIn; const o = calcSeller(i);
  const facts: [string, string][] = [
    ["Sale price", usd(o.price, false)],
    ...(o.payoffTotal ? [["Mortgage and lien payoffs", `-${usd(o.payoffTotal, false)}`] as [string, string]] : []),
    ["Cost of selling", `-${usd(o.chargeTotal, false)}`],
    ["Estimated net proceeds", usd(o.net, false)],
  ];
  const items = [...o.charges.filter((c: any) => c.amount).map((c: any) => `${c.label}: ${usd(c.amount, false)}`)];
  return { i, summary: { ...o.summary, address: String(i.address ?? "").trim() }, facts, listTitle: "What it costs to sell", items,
    headline: "Your net sheet", badge: { label: "Estimated net proceeds", value: usd(o.net, false) }, key: `${usd(o.net, false)} net`, price: o.price, location: i.address };
}
