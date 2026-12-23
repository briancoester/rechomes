import { usd, dateText } from "@/lib/calc/format";
import { LOAN_LABEL } from "@/lib/calc/rates";
import type { BuyerIn, BuyerOut } from "@/lib/calc/buyer";
import type { SellerIn, SellerOut } from "@/lib/calc/seller";
import { STATE_NAME } from "@/lib/calc/jurisdictions";

export type Preparer = { name: string; company?: string | null; phone?: string | null; email?: string | null; license?: string | null } | null;
type Row = { label: string; amount: number; note?: string };

function Table({ title, rows, total, totalLabel }: { title: string; rows: Row[]; total?: number; totalLabel?: string }) {
  return (
    <section className="sr-sec">
      <h4>{title}</h4>
      <table><tbody>
        {rows.map((r, k) => <tr key={k}><td>{r.label}{r.note && <small> · {r.note}</small>}</td><td>{usd(r.amount)}</td></tr>)}
        {total !== undefined && <tr className="tot"><td>{totalLabel ?? "Total"}</td><td>{usd(total)}</td></tr>}
      </tbody></table>
    </section>
  );
}
function Head({ title, sub, rows, prepared, fileNumber }: { title: string; sub: string; rows: [string, string][]; prepared: Preparer; fileNumber: string }) {
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  return (
    <>
      <div className="sr-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/rec-homes-logo.png" alt="rec.homes" height={34} />
        <div><b>Real Estate Connection</b><span>Coester Real Estate Services, LLC</span><span>my.rec.homes</span></div>
      </div>
      <h2 className="sr-title">{title}</h2>
      <p className="sr-sub">{[sub, fileNumber, `Prepared ${today}`].filter(Boolean).join(" · ")}</p>
      <dl className="sr-meta">{rows.filter((r) => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {prepared && <p className="sr-by">Prepared for you by <b>{prepared.name}</b>{prepared.company ? `, ${prepared.company}` : ""}{prepared.phone ? ` · ${prepared.phone}` : ""}{prepared.email ? ` · ${prepared.email}` : ""}{prepared.license ? ` · License ${prepared.license}` : ""}</p>}
    </>
  );
}
function Sign({ who }: { who: string }) {
  return <div className="sr-sign"><div><i />{who}<small>Date</small></div><div><i />{who}<small>Date</small></div></div>;
}

export function BuyerReport({ i, o, prepared, fileNumber }: { i: BuyerIn; o: BuyerOut; prepared: Preparer; fileNumber: string }) {
  const cash = i.loan === "cash";
  const loanLine = cash ? "Cash purchase" : `${LOAN_LABEL[i.loan]} · ${i.term}-year fixed · ${i.rate}%`;
  return (
    <article className="sr">
      <Head title="Buyer's Estimated Closing Costs" sub="Buyer acquisition sheet" fileNumber={fileNumber} prepared={prepared} rows={[
        ["Buyer", i.buyer], ["Property", i.address], ["Area", o.J ? `${o.J.name}${o.J.state === "DC" ? "" : `, ${STATE_NAME[o.J.state]}`}` : ""],
        ["Settlement date", dateText(i.closeDate)], ["Loan", loanLine], ["Purchase price", usd(o.price)],
      ]} />
      <div className="sr-kpis">
        <div><span>Cash needed at settlement</span><b>{usd(o.cashAtSettlement, false)}</b></div>
        <div><span>Estimated monthly payment</span><b>{usd(o.monthlyTotal, false)}</b></div>
        <div><span>{cash ? "Cash purchase" : "Loan amount"}</span><b>{cash ? usd(o.price, false) : usd(o.total, false)}</b></div>
      </div>
      {!cash && <Table title="Your loan" rows={[
        { label: "Purchase price", amount: o.price }, { label: `Down payment (${o.downPct.toFixed(1).replace(/\.0$/, "")}%)`, amount: o.down },
        { label: "Base loan amount", amount: o.base },
        ...(o.financed ? [{ label: `${o.upfrontLabel}, added to loan`, amount: o.financed }] : []),
      ]} total={o.total} totalLabel="Total loan amount" />}
      {o.groups.filter((g) => g.lines.length).map((g) => <Table key={g.key} title={g.title} rows={g.lines} total={g.total} totalLabel="Subtotal" />)}
      <div className="sr-sec"><table><tbody><tr className="grand"><td>Total closing costs</td><td>{usd(o.closingTotal)}</td></tr></tbody></table></div>
      {o.prepaids.length > 0 && <Table title="Prepaid items" rows={o.prepaids} total={o.prepaidTotal} />}
      {o.escrows.length > 0 && <Table title="Lender escrow deposits" rows={o.escrows} total={o.escrowTotal} />}
      {o.reimb.length > 0 && <Table title="Reimbursements to the seller" rows={o.reimb} total={o.reimbTotal} />}
      <Table title="Transaction summary" rows={[
        { label: "Purchase price", amount: o.price }, { label: "Closing costs", amount: o.closingTotal }, { label: "Prepaids", amount: o.prepaidTotal },
        { label: "Lender escrows", amount: o.escrowTotal }, { label: "Reimbursements to seller", amount: o.reimbTotal },
        { label: "Total acquisition cost", amount: o.acquisition },
        ...(cash ? [] : [{ label: "Less: total loan", amount: -o.total }]),
        ...(o.assist ? [{ label: "Less: seller credit", amount: -o.assist }] : []),
        ...(o.dpa ? [{ label: "Less: down-payment assistance", amount: -o.dpa }] : []),
      ]} />
      <section className="sr-sec"><table><tbody>
        <tr className="hi"><td>Estimated cash needed to purchase</td><td>{usd(o.cashToPurchase)}</td></tr>
        {o.earnest > 0 && <tr><td>Less: earnest money already paid</td><td>{usd(-o.earnest)}</td></tr>}
        {o.poc > 0 && <tr><td>Less: costs paid before closing</td><td>{usd(-o.poc)}</td></tr>}
        <tr className="grand"><td>Estimated cash needed at settlement</td><td>{usd(o.cashAtSettlement)}</td></tr>
      </tbody></table></section>
      {!cash && <Table title="Estimated monthly payment" rows={[
        { label: "Principal and interest", amount: o.pi }, { label: "Property taxes", amount: o.monthlyTax }, { label: "Homeowner's insurance", amount: o.monthlyIns },
        { label: o.miKind && o.monthlyMI ? o.miKind : "Mortgage insurance", amount: o.monthlyMI }, { label: "HOA or condo fee", amount: o.monthlyHoa },
      ].filter((r) => r.amount)} total={o.monthlyTotal} totalLabel="Estimated monthly payment" />}
      {o.miNote && !cash && <p className="sr-fine"><b>{o.miKind}:</b> {o.miNote}</p>}
      <p className="sr-fine"><b>Notice to buyer:</b> You are encouraged to obtain an owner&apos;s title insurance policy to protect yourself. It is different from the lender&apos;s policy, which does not protect you from claims against the title. Policies come in standard and enhanced versions, so ask a title agent about your options.</p>
      <p className="sr-fine">These figures are estimates only. They will be adjusted at final settlement. Your monthly payment may be higher or lower because of the rate, loan type, term, taxes and insurance. Confirm exact loan costs and terms with your lender and exact title charges with the title company. This sheet is not a Loan Estimate or Closing Disclosure and is not a loan commitment. I (we) acknowledge receipt of a copy of this information.</p>
      <Sign who="Buyer" />
    </article>
  );
}

export function SellerReport({ i, o, prepared, fileNumber, scenarios, needPrice }: { i: SellerIn; o: SellerOut; prepared: Preparer; fileNumber: string; scenarios: { label: string; price: number; net: number }[]; needPrice: number | null }) {
  return (
    <article className="sr">
      <Head title="Seller's Estimated Net Sheet" sub="Seller net sheet" fileNumber={fileNumber} prepared={prepared} rows={[
        ["Seller", i.seller], ["Property", i.address], ["Area", o.J ? `${o.J.name}${o.J.state === "DC" ? "" : `, ${STATE_NAME[o.J.state]}`}` : ""],
        ["Settlement date", dateText(i.closeDate)], ["Sale price", usd(o.price)],
      ]} />
      <div className="sr-kpis">
        <div><span>Estimated net proceeds</span><b>{usd(o.net, false)}</b></div>
        <div><span>Total cost of selling</span><b>{usd(o.chargeTotal, false)}</b></div>
        <div><span>Net as a share of price</span><b>{o.netPct.toFixed(1)}%</b></div>
      </div>
      <Table title="Sale and payoffs" rows={[{ label: "Sale price", amount: o.price }, ...o.payoffs.map((p) => ({ ...p, amount: -p.amount }))]} />
      <section className="sr-sec"><table><tbody><tr className="hi"><td>Gross equity</td><td>{usd(o.grossEquity)}</td></tr></tbody></table></section>
      <Table title="Charges paid by the seller" rows={o.charges} total={o.chargeTotal} totalLabel="Total charges to seller" />
      {o.credits.length > 0 && <Table title="Credits to the seller" rows={o.credits} total={o.creditTotal} totalLabel="Total credits to seller" />}
      <Table title="Settlement summary" rows={[
        { label: "Sale price", amount: o.price }, { label: "Mortgage and lien payoffs", amount: -o.payoffTotal },
        { label: "Charges to seller", amount: -o.chargeTotal }, ...(o.creditTotal ? [{ label: "Credits to seller", amount: o.creditTotal }] : []),
      ]} />
      <section className="sr-sec"><table><tbody><tr className="grand"><td>Estimated net proceeds to the seller</td><td>{usd(o.net)}</td></tr></tbody></table></section>
      {o.price > 0 && (
        <section className="sr-sec"><h4>What if the price changes?</h4>
          <table><tbody>{scenarios.map((s) => <tr key={s.label} className={s.label === "Your price" ? "hi" : ""}><td>{s.label} · {usd(s.price, false)}</td><td>{usd(s.net)}</td></tr>)}</tbody></table>
          {needPrice !== null && <p className="sr-fine" style={{ marginTop: 8 }}>To net {usd(i.targetNet, false)}, the sale price would need to be about <b>{usd(needPrice, false)}</b>.</p>}
        </section>
      )}
      <p className="sr-fine">These figures are estimates only. They will be adjusted at final settlement. Payoff amounts come from your lender&apos;s payoff statement, and taxes and fees are confirmed by the title company. This is not a legal, tax or accounting document, so ask a tax adviser about any gain on the sale. I (we) acknowledge receipt of a copy of this information.</p>
      <Sign who="Seller" />
    </article>
  );
}
