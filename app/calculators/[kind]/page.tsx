import { notFound } from "next/navigation";
import type { Metadata } from "next";
import SheetCalc from "@/components/SheetCalc";
import { getMe } from "@/lib/auth";
import { defaultBuyer } from "@/lib/calc/buyer";
import { defaultSeller } from "@/lib/calc/seller";
import { startingRate } from "@/lib/calc/rates";

export const dynamic = "force-dynamic";

const COPY = {
  buyer: { title: "Buyer acquisition sheet", meta: "Free home buying closing cost calculator for Maryland, DC and Virginia. See the cash you need to close and your monthly payment." },
  seller: { title: "Seller net sheet", meta: "Free home seller net sheet calculator for Maryland, DC and Virginia. See what you walk away with after payoff, commission, taxes and fees." },
} as const;

export function generateMetadata({ params }: { params: { kind: string } }): Metadata {
  const c = COPY[params.kind as keyof typeof COPY];
  return c ? { title: `${c.title} (free calculator) · My.REC.Homes`, description: c.meta } : {};
}

export default async function PublicCalculator({ params }: { params: { kind: string } }) {
  if (params.kind !== "buyer" && params.kind !== "seller") notFound();
  const kind = params.kind;
  const me = await getMe();
  const account = me ? { first: me.first_name && me.first_name !== "Friend" ? me.first_name : "", last: me.last_name ?? "", email: me.email, signedIn: true } : null;
  // Sample numbers so the page shows a real result straight away. Everything is editable.
  const initial = kind === "buyer"
    ? defaultBuyer({ price: 400000, downPct: 5, rate: startingRate("conv", 30), insuranceYear: 1400 })
    : defaultSeller({ price: 450000, payoff1: 250000 });
  return (
    <div className="stack bleed sheet-page">
      <SheetCalc key={kind} mode="public" account={account} kind={kind} fileId="" fileNumber="" initial={initial} sheetId={null} sheetName="" saved={[]}
        prepared={null} backHref="/calculators" title={COPY[kind].title} />
    </div>
  );
}
