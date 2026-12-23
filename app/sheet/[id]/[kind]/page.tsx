import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, isStaffRole } from "@/lib/auth";
import Link from "next/link";
import SheetCalc from "@/components/SheetCalc";
import SheetHistory from "@/components/SheetHistory";
import { stamp } from "@/lib/calc/history";
import { defaultBuyer, type BuyerIn } from "@/lib/calc/buyer";
import { defaultSeller, type SellerIn } from "@/lib/calc/seller";
import { jurisByKey } from "@/lib/calc/jurisdictions";
import { midpoint, stateFrom } from "@/lib/calc/format";
import { addressLines } from "@/lib/address";
import { displayPhone } from "@/lib/phone";
import { startingRate, type Credit, type Loan } from "@/lib/calc/rates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Estimate sheet · My.REC.Homes" };

const creditFrom = (t: unknown): Credit => {
  const s = String(t ?? "");
  return /800/.test(s) ? "760" : /725/.test(s) ? "720" : /675/.test(s) ? "680" : /600/.test(s) ? "640" : "720";
};
const loanFrom = (t: unknown): Loan => {
  const first = (Array.isArray(t) ? t[0] : t) as string | undefined;
  const m = String(first ?? "").toLowerCase();
  return m.includes("fha") ? "fha" : m.includes("va") ? "va" : m.includes("usda") ? "usda" : m.includes("cash") ? "cash" : "conv";
};

export default async function SheetPage({ params, searchParams }: { params: { id: string; kind: string }; searchParams: { s?: string; new?: string; v?: string } }) {
  if (params.kind !== "buyer" && params.kind !== "seller") notFound();
  const kind = params.kind as "buyer" | "seller";
  const me = await getMe();
  if (!me) redirect("/");
  const supabase = supabaseServer();
  const { data: file } = await supabase.from("files")
    .select("id, file_number, journey, data, profiles:owner_id (first_name, last_name)").eq("id", params.id).maybeSingle();
  if (!file) notFound();

  const [{ data: rows }, { data: team }] = await Promise.all([
    supabase.from("calc_sheets").select("id, name, inputs, summary, updated_at").eq("file_id", file.id).eq("kind", kind).is("deleted_at", null).order("updated_at", { ascending: false }),
    supabase.from("assignments").select("role, profiles:professional_id (first_name, last_name, phone, email, company, license_number)").eq("file_id", file.id).is("released_at", null),
  ]);
  const saved = rows ?? [];
  const current = searchParams.new ? null : saved.find((r: any) => r.id === searchParams.s) ?? saved[0] ?? null;

  const { data: vrows } = current
    ? await supabase.from("calc_sheet_versions").select("id, sheet_id, version_no, name, inputs, summary, note, saved_by_name, saved_at").eq("sheet_id", current.id).order("version_no", { ascending: false })
    : { data: [] as any[] };
  const versions = (vrows ?? []) as any[];
  const viewing = searchParams.v ? versions.find((v) => v.id === searchParams.v) ?? null : null;

  const d: any = file.data ?? {};
  const owner: any = file.profiles;
  const ownerName = [owner?.first_name, owner?.last_name].filter((x: string) => x && x !== "Friend").join(" ");
  const a = d.street ? addressLines({ street: d.street, unit: d.unit, city: d.city, state: d.state, zip: d.zip }) : null;
  const address = a ? [a.line1, a.line2].filter(Boolean).join(", ") : "";
  const st = stateFrom(d.state);

  let initial: BuyerIn | SellerIn;
  if (kind === "buyer") {
    const loan = loanFrom(d.loanType);
    const price = midpoint(d.price);
    initial = defaultBuyer({
      buyer: ownerName, address, state: st, juris: st === "DC" ? "DC:DC" : "", price, firstTime: d.firstTime === "Yes",
      loan, rate: startingRate(loan, 30), credit: creditFrom(d.credit),
      downPct: loan === "va" || loan === "usda" ? 0 : loan === "fha" ? 3.5 : 5,
      annualTax: 0, insuranceYear: Math.round(price * 0.0035),
    });
    if (st === "DC" && price) (initial as BuyerIn).annualTax = Math.round(price * (jurisByKey("DC:DC")?.taxRate ?? 0) / 100);
  } else {
    const payoffText = String(d.payoff ?? d.balance ?? "");
    initial = defaultSeller({
      seller: ownerName, address, state: st, juris: st === "DC" ? "DC:DC" : "", price: midpoint(d.ownerValue ?? d.price),
      payoff1: /no mortgage/i.test(payoffText) ? 0 : midpoint(payoffText),
    });
    if (st === "DC" && (initial as SellerIn).price) (initial as SellerIn).annualTax = Math.round((initial as SellerIn).price * (jurisByKey("DC:DC")?.taxRate ?? 0) / 100);
  }
  const startInputs: any = viewing ? { ...initial, ...(viewing.inputs as object) } : current ? { ...initial, ...(current.inputs as object) } : initial;
  // Rate and county are shown from what was saved; a fresh sheet starts from today's starting rate.

  const pros: any[] = team ?? [];
  const pick = pros.find((p) => p.role === "agent") ?? pros.find((p) => !["loan_officer", "staff"].includes(p.role)) ?? pros[0];
  const pp: any = pick?.profiles;
  const prepared = pp ? { name: [pp.first_name, pp.last_name].filter(Boolean).join(" "), company: pp.company ?? "Real Estate Connection", phone: pp.phone ? displayPhone(pp.phone) : null, email: pp.email, license: pp.license_number ?? null } : null;

  const title = kind === "buyer" ? "Buyer acquisition sheet" : "Seller net sheet";
  return (
    <div className="stack bleed sheet-page">
      <SheetCalc key={`${current?.id ?? "new"}-${viewing?.id ?? "latest"}`} kind={kind} fileId={file.id} fileNumber={file.file_number} initial={startInputs} sheetId={current?.id ?? null}
        sheetName={viewing?.name ?? current?.name ?? (saved.length ? `Estimate ${saved.length + 1}` : "Estimate 1")}
        saved={saved.map((r: any) => ({ id: r.id, name: r.name, updated_at: r.updated_at, summary: r.summary }))}
        prepared={prepared} backHref={isStaffRole(me.role) ? `/admin/file/${file.id}` : `/file/${file.id}`} title={title} />
      {viewing && (
        <div className="sc-warn" role="status" style={{ marginTop: 14 }}>
          <p>You are looking at version {viewing.version_no}, saved {stamp(viewing.saved_at)}. Saving from here adds a new version and keeps the others. <Link href={`/sheet/${file.id}/${kind}?s=${current!.id}`}>Go to the latest version</Link></p>
        </div>
      )}
      {current && versions.length > 0 && (
        <div className="card sh-card" id="history">
          <h2>Saved history</h2>
          <p className="muted small" style={{ margin: "6px 0 10px" }}>Every save is kept with its date and time, so you can see how this estimate changed.</p>
          <SheetHistory fileId={file.id} kind={kind} versions={versions} activeId={viewing?.id} />
        </div>
      )}
    </div>
  );
}
