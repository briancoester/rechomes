import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free real estate calculators · My.REC.Homes",
  description: "Free seller net sheet and buyer closing cost calculators for Maryland, DC and Virginia. No sign-in needed.",
};

const TOOLS = [
  { href: "/calculators/seller", name: "Seller net sheet", tag: "Selling", color: "#F08A24", line: "See what you would walk away with after your mortgage payoff, agent commissions, transfer and recording taxes, and fees. Try different prices side by side.",
    bullets: ["Net proceeds at your price", "What if the price is higher or lower", "The price you need to hit your number"] },
  { href: "/calculators/buyer", name: "Buyer acquisition sheet", tag: "Buying", color: "#0B5FBF", line: "See the cash you need to close and your monthly payment, with loan fees, title insurance, taxes and escrows included. FHA, VA, USDA, conventional or cash.",
    bullets: ["Cash needed at settlement", "Monthly payment with taxes and insurance", "Down payment and seller credit options"] },
];

export default function Calculators() {
  return (
    <div className="stack">
      <div>
        <h1>Free real estate calculators</h1>
        <p className="lead" style={{ marginTop: 6 }}>Know your numbers before you list or make an offer. Built for Maryland, DC and Northern Virginia. No sign-in needed.</p>
      </div>
      <div className="calc-tiles">
        {TOOLS.map((t) => (
          <div key={t.href} className="card" style={{ borderTop: `4px solid ${t.color}`, display: "grid", gap: 10, alignContent: "start" }}>
            <span className="muted small" style={{ textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 700 }}>{t.tag}</span>
            <h2 style={{ margin: 0 }}>{t.name}</h2>
            <p style={{ margin: 0 }}>{t.line}</p>
            <ul style={{ margin: 0, paddingLeft: 18 }} className="muted">{t.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
            <Link className="btn" href={t.href} style={{ width: "auto", justifySelf: "start" }}>Open the calculator</Link>
          </div>
        ))}
      </div>
      <div className="card">
        <h3 style={{ margin: 0 }}>Want to keep your numbers?</h3>
        <p className="muted" style={{ margin: "6px 0 0" }}>Print or save any sheet as a PDF for free. If you save it, we&apos;ll email you a copy and set up your free My.REC.Homes account, so you can update the numbers when rates, prices or offers change. Every save is kept with its date.</p>
      </div>
      <p className="disclaim" style={{ marginTop: 0 }}>Estimates only. These are not a Loan Estimate or Closing Disclosure, a loan commitment, or tax or legal advice. Your lender and title company will give you exact numbers.</p>
    </div>
  );
}
