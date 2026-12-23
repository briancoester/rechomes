"use client";
import PublicSave from "./PublicSave";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { calcBuyer, estOwnerTitle, estLenderTitle, type BuyerIn } from "@/lib/calc/buyer";
import { calcSeller, netAt, priceForNet, type SellerIn } from "@/lib/calc/seller";
import { JURISDICTIONS, jurisByKey, rateAt, STATE_NAME } from "@/lib/calc/jurisdictions";
import { CREDIT, LOAN_LABEL, RATES, startingRate, MIN_DOWN, type Loan } from "@/lib/calc/rates";
import { usd } from "@/lib/calc/format";
import { BuyerReport, SellerReport, type Preparer } from "./SheetReport";

type Saved = { id: string; name: string; updated_at: string; summary: any };
type Props = { kind: "buyer" | "seller"; fileId: string; fileNumber: string; initial: any; sheetId: string | null; sheetName: string; saved: Saved[]; prepared: Preparer; backHref: string; title: string; mode?: "public"; account?: { first: string; last: string; email: string; signedIn: boolean } | null };

/* ---------- small inputs ---------- */
function Num({ value, onChange, prefix, suffix, dec = 0, max, placeholder = "0", label, hint, blankZero = true, id }: {
  value: number; onChange: (n: number) => void; prefix?: string; suffix?: string; dec?: number; max?: number; placeholder?: string; label?: string; hint?: string; blankZero?: boolean; id?: string;
}) {
  const show = (n: number) => (n || !blankZero ? (dec ? String(n) : Math.round(n).toLocaleString("en-US")) : "");
  const [t, setT] = useState(show(value)); const focus = useRef(false);
  useEffect(() => { if (!focus.current) setT(show(value)); /* eslint-disable-next-line */ }, [value]);
  function on(e: React.ChangeEvent<HTMLInputElement>) {
    let raw = e.target.value.replace(dec ? /[^\d.]/g : /\D/g, "");
    if (dec) { const p = raw.split("."); raw = p[0] + (p.length > 1 ? "." + p.slice(1).join("").slice(0, dec) : ""); }
    let n = raw === "" || raw === "." ? 0 : Number(raw);
    if (max !== undefined && n > max) { n = max; raw = String(max); }
    setT(dec ? raw : raw === "" ? "" : Number(raw).toLocaleString("en-US")); onChange(n);
  }
  const box = (
    <span className="num">
      {prefix && <i className="pre">{prefix}</i>}
      <input id={id} inputMode={dec ? "decimal" : "numeric"} value={t} placeholder={placeholder} aria-label={label}
        style={{ paddingLeft: prefix ? 28 : undefined, paddingRight: suffix ? 30 : undefined }}
        onFocus={() => { focus.current = true; }} onBlur={() => { focus.current = false; setT(show(value)); }} onChange={on} />
      {suffix && <i className="suf">{suffix}</i>}
    </span>
  );
  if (!label) return box;
  return <label className="f">{label}{hint && <span className="hint">{hint}</span>}{box}</label>;
}
const Seg = <T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label?: string }) => (
  <div className="f">{label}<div className="seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div></div>
);
const Txt = ({ label, value, onChange, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) => (
  <label className="f">{label}{hint && <span className="hint">{hint}</span>}<input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>
);
const Grid = ({ children }: { children: React.ReactNode }) => <div className="sc-grid">{children}</div>;
function Extras({ list, onChange, noun }: { list: { label: string; amount: number }[]; onChange: (l: { label: string; amount: number }[]) => void; noun: string }) {
  return (
    <div className="f" style={{ marginTop: 14 }}>
      {list.map((e, k) => (
        <div key={k} className="sc-extra">
          <input aria-label={`${noun} name`} placeholder="What is it for?" value={e.label} onChange={(ev) => onChange(list.map((x, j) => (j === k ? { ...x, label: ev.target.value } : x)))} />
          <Num value={e.amount} prefix="$" label={`${noun} amount`} onChange={(n) => onChange(list.map((x, j) => (j === k ? { ...x, amount: n } : x)))} />
          <button type="button" className="btn ghost sm" aria-label="Remove" onClick={() => onChange(list.filter((_, j) => j !== k))}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn ghost sm" onClick={() => onChange([...list, { label: "", amount: 0 }])}>+ Add another {noun.toLowerCase()}</button>
    </div>
  );
}
function Section({ title, sub, children, open = true }: { title: string; sub?: string; children: React.ReactNode; open?: boolean }) {
  return <details className="card sc-card" open={open}><summary><h3>{title}</h3>{sub && <span className="muted small">{sub}</span>}</summary><div className="sc-body">{children}</div></details>;
}
function Place({ s, set }: { s: { state: "MD" | "DC" | "VA"; juris: string }; set: (p: any) => void }) {
  const opts = JURISDICTIONS.filter((j) => j.state === s.state);
  return (
    <>
      <Seg label="State" value={s.state} onChange={(v) => set({ state: v })} options={[["MD", "Maryland"], ["DC", "DC"], ["VA", "Virginia"]]} />
      {s.state !== "DC" && (
        <label className="f">{s.state === "MD" ? "County" : "County or city"}
          <select value={s.juris} onChange={(e) => set({ juris: e.target.value })}>
            <option value="">{s.state === "MD" ? "Choose the county" : "Choose the county or city"}</option>
            {opts.map((j) => <option key={j.key} value={j.key}>{j.name}</option>)}
          </select>
        </label>
      )}
    </>
  );
}

/* ---------- main ---------- */
export default function SheetCalc(p: Props) {
  const router = useRouter();
  const buyer = p.kind === "buyer";
  const [i, setI] = useState<any>(p.initial);
  const [name, setName] = useState(p.sheetName);
  const [sheetId, setSheetId] = useState<string | null>(p.sheetId);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState(""); const [dirty, setDirty] = useState(false);

  /** Applies a change, then keeps the estimates (tax, insurance, rate) in step with what was typed. */
  function set(patch: any) {
    setDirty(true); setMsg("");
    setI((prev: any) => {
      let n = { ...prev, ...patch };
      if (patch.state && patch.state !== prev.state && !jurisByKey(n.juris)?.key.startsWith(patch.state)) n.juris = patch.state === "DC" ? "DC:DC" : "";
      const J = jurisByKey(n.juris);
      if (("price" in patch || "juris" in patch || "state" in patch) && n.taxIsEstimate) n.annualTax = J && n.price ? Math.round(n.price * J.taxRate / 100) : 0;
      if (buyer) {
        if (("price" in patch) && n.insIsEstimate !== false) n.insuranceYear = Math.round(n.price * 0.0035);
        if (("loan" in patch || "term" in patch) && !n.rateEdited) n.rate = startingRate(n.loan, n.term);
        if ("loan" in patch) {
          if (n.loan === "va" || n.loan === "usda") { n.downPct = 0; n.downMode = "pct"; }
          else if (n.loan === "fha" && prev.loan !== "fha" && n.downPct < 3.5) n.downPct = 3.5;
          else if (n.loan === "conv" && n.downPct < 3) n.downPct = 5;
          if (n.loan === "va" || n.loan === "usda" || n.loan === "fha") n.miEscrowMonths = n.loan === "va" ? 0 : 2;
        }
      }
      return n;
    });
  }
  const buyerOut = useMemo(() => (buyer ? calcBuyer(i as BuyerIn) : null), [i, buyer]);
  const sellerOut = useMemo(() => (!buyer ? calcSeller(i as SellerIn) : null), [i, buyer]);
  const scen = useMemo(() => {
    if (buyer || !i.price) return [];
    return [[-0.05, "5% lower"], [-0.025, "2.5% lower"], [0, "Your price"], [0.025, "2.5% higher"], [0.05, "5% higher"]].map(([d, label]: any) => {
      const price = Math.round(i.price * (1 + d)); return { label, price, net: netAt(i, price) };
    });
  }, [i, buyer]);
  const need = useMemo(() => (buyer ? null : priceForNet(i, i.targetNet)), [i, buyer]);
  const key = buyer ? buyerOut!.cashAtSettlement : sellerOut!.net;

  async function save(asNew: boolean) {
    setBusy(asNew ? "copy" : "save"); setErr(""); setMsg("");
    // A sheet still called "Estimate 2" takes the property address as its name, so a dozen homes are easy to tell apart.
    const auto = /^Estimate \d+$/.test(name.trim()) && String(i.address ?? "").trim() ? String(i.address).trim().slice(0, 80) : name;
    const base = asNew && sheetId ? `${auto} (copy)` : auto;
    const sum: any = { ...(buyer ? buyerOut : sellerOut)!.summary, address: String(i.address ?? "").trim() };
    if (buyer) { sum.tax = i.annualTax; sum.hoa = i.hoaMonthly; sum.loanType = i.loan; sum.downPct = i.downPct; sum.rate = i.rate; }
    const body = { fileId: p.fileId, kind: p.kind, name: base.trim() || "Estimate", inputs: i, summary: sum, note: note.trim(), id: asNew ? undefined : sheetId };
    const res = await fetch("/api/sheets", { method: sheetId && !asNew ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy("");
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(j.error ?? "That didn't save. Try again."); return; }
    setDirty(false); setNote(""); setMsg(j.unchanged ? "Nothing changed since the last save." : `Saved${j.version ? ` as version ${j.version}` : ""}, ${new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`);
    if (!sheetId || asNew) { setSheetId(j.id); setName(j.name); router.replace(`/sheet/${p.fileId}/${p.kind}?s=${j.id}`); } else router.refresh();
  }
  async function remove() {
    if (!sheetId || !confirm("Delete this saved sheet?")) return;
    setBusy("del");
    const res = await fetch(`/api/sheets?id=${sheetId}`, { method: "DELETE" }); setBusy("");
    if (res.ok) router.replace(`/sheet/${p.fileId}/${p.kind}?new=1`); else setErr("That didn't delete. Try again.");
  }
  function print() {
    const old = document.title; document.title = `${p.fileNumber} ${buyer ? "Buyer acquisition sheet" : "Seller net sheet"}${i.address ? " - " + i.address : ""}`;
    const back = () => { document.title = old; window.removeEventListener("afterprint", back); };
    window.addEventListener("afterprint", back); window.print();
  }

  const J = jurisByKey(i.juris);
  const warn = (buyer ? buyerOut!.warnings : sellerOut!.warnings);
  const B = i as BuyerIn, S = i as SellerIn;
  const estTag = (on: boolean) => on ? <span className="tag" style={{ marginLeft: 6 }}>estimate</span> : null;

  return (
    <div className="sheet">
      <div className="noprint stack">
        <p className="muted small" style={{ margin: 0 }}><Link href={p.backHref}>{p.mode === "public" ? "← All calculators" : "← Back to the file"}</Link></p>
        <h1>{p.title}</h1>
        <p className="lead" style={{ marginTop: 6 }}>{p.mode === "public" ? "Free and no sign-in needed. Fill in what you know and the numbers update as you type. Print it any time, or save it to get a copy by email." : "Fill in what you know and the numbers update as you type. Save it, print it or save it as a PDF."}</p>

        <div className="sc-saved">
          {p.saved.map((s) => <Link key={s.id} href={`/sheet/${p.fileId}/${p.kind}?s=${s.id}`} className={"chip" + (s.id === sheetId ? " on" : "")} aria-current={s.id === sheetId ? "page" : undefined}>{s.name}</Link>)}
          {(sheetId || p.saved.length > 0) && <Link href={`/sheet/${p.fileId}/${p.kind}?new=1`} className="chip">+ New estimate</Link>}
        </div>
      </div>

      <div className="sc-layout">
        <div className="sc-form noprint stack">
          {p.mode === "public" ? <PublicSave kind={p.kind} inputs={i} account={p.account ?? null} onPrint={print} /> : (
          <div className="card sc-save">
            <label className="f" style={{ marginTop: 0 }}>Name this sheet<input value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} placeholder={buyer ? "Offer at $450,000" : "Listing at $700,000"} /></label>
            <label className="f">Note for the record (optional)<span className="hint">For example: sent to client, after offer, new rate. Saved with the date and time.</span><input value={note} maxLength={300} placeholder="Sent to client" onChange={(e) => setNote(e.target.value)} /></label>
            <div className="sc-actions">
              <button className="btn sm" type="button" disabled={!!busy} onClick={() => save(false)}>{busy === "save" ? "Saving…" : sheetId ? "Save changes" : "Save"}</button>
              {sheetId && <button className="btn ghost sm" type="button" disabled={!!busy} onClick={() => save(true)}>Save as new</button>}
              <button className="btn ghost sm" type="button" onClick={print}>Print or save as PDF</button>
              {sheetId && <button className="btn ghost sm" type="button" disabled={!!busy} onClick={remove}>Delete</button>}
            </div>
            <p className="err" role="alert" style={{ margin: "8px 0 0" }}>{err}</p>
            {msg && <p className="ok-line" role="status">{msg}</p>}
            {dirty && !msg && <p className="muted small" style={{ margin: "6px 0 0" }}>You have changes that aren&apos;t saved yet.</p>}
          </div>
          )}

          {warn.length > 0 && <div className="sc-warn" role="status">{warn.map((w, k) => <p key={k}>{w}</p>)}</div>}

          {buyer ? (
            <>
              <Section title="The home" sub="Where it is and what it costs">
                <Grid><Txt label="Buyer name" value={B.buyer} onChange={(v) => set({ buyer: v })} /><Txt label="Property address" value={B.address} onChange={(v) => set({ address: v })} /></Grid>
                <Place s={B} set={set} />
                <Grid>
                  <Num label="Purchase price" prefix="$" value={B.price} max={20_000_000} onChange={(n) => set({ price: n })} />
                  <label className="f">Settlement date<input type="date" value={B.closeDate} onChange={(e) => set({ closeDate: e.target.value })} /></label>
                </Grid>
                {B.state === "MD" && <Seg label="First home purchase in Maryland?" value={B.firstTime ? "y" : "n"} onChange={(v) => set({ firstTime: v === "y" })} options={[["y", "Yes"], ["n", "No"]]} />}
                <Grid>
                  <Num label="Property taxes per year" hint={B.taxIsEstimate ? "A rough guess for the area. Use the tax bill if you have it." : "From the tax bill or listing"} prefix="$" value={B.annualTax} onChange={(n) => set({ annualTax: n, taxIsEstimate: false })} />
                  <Num label="HOA or condo fee per month" prefix="$" value={B.hoaMonthly} onChange={(n) => set({ hoaMonthly: n })} />
                </Grid>
              </Section>

              <Section title="The loan" sub="Type, down payment and rate">
                <div className="f">Loan type
                  <div className="chips" role="group" aria-label="Loan type" style={{ marginTop: 8 }}>
                    {(["conv", "fha", "va", "usda", "cash"] as Loan[]).map((l) => <button key={l} type="button" className={"chip" + (B.loan === l ? " on" : "")} aria-pressed={B.loan === l} onClick={() => set({ loan: l })}>{LOAN_LABEL[l]}</button>)}
                  </div>
                  <span className="hint">{B.loan === "conv" ? "3% down at the lowest. PMI applies below 20% down." : B.loan === "fha" ? "3.5% down with a 580+ score. Adds upfront and monthly mortgage insurance." : B.loan === "va" ? "No down payment for eligible veterans. Adds a one-time funding fee, no monthly insurance." : B.loan === "usda" ? "No down payment in eligible areas. Adds a 1% fee and 0.35% a year." : "No loan, so no lender fees."}</span>
                </div>
                {B.loan !== "cash" && (
                  <>
                    <Seg label="Down payment as" value={B.downMode} onChange={(v) => set({ downMode: v })} options={[["pct", "Percent"], ["amt", "Dollars"]]} />
                    <Grid>
                      {B.downMode === "pct"
                        ? <Num label="Down payment" suffix="%" dec={2} max={100} value={B.downPct} hint={`Minimum for this loan: ${MIN_DOWN[B.loan]}%`} blankZero={false} onChange={(n) => set({ downPct: n })} />
                        : <Num label="Down payment" prefix="$" value={B.downAmt} onChange={(n) => set({ downAmt: n })} />}
                      <label className="f">Loan length<select value={B.term} onChange={(e) => set({ term: Number(e.target.value) })}>{[30, 20, 15].map((t) => <option key={t} value={t}>{t} years</option>)}</select></label>
                    </Grid>
                    <Grid>
                      <Num label="Interest rate" suffix="%" dec={3} max={20} blankZero={false} value={B.rate}
                        hint={B.rateEdited ? "Your number" : `Starting point: ${RATES.source}, ${RATES.asOf}. Use your lender's quote.`} onChange={(n) => set({ rate: n, rateEdited: true })} />
                      <label className="f">Credit score<select value={B.credit} onChange={(e) => set({ credit: e.target.value })}>{CREDIT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                    </Grid>
                    {(B.loan === "fha" || B.loan === "va" || B.loan === "usda") && (
                      <Seg label={B.loan === "fha" ? "Add the upfront insurance to the loan?" : B.loan === "va" ? "Add the funding fee to the loan?" : "Add the guarantee fee to the loan?"} value={B.financeUpfront ? "y" : "n"} onChange={(v) => set({ financeUpfront: v === "y" })} options={[["y", "Yes, add it"], ["n", "No, pay at closing"]]} />
                    )}
                    {B.loan === "va" && (
                      <Grid>
                        <Seg label="First time using the VA loan?" value={B.vaFirstUse ? "y" : "n"} onChange={(v) => set({ vaFirstUse: v === "y" })} options={[["y", "Yes"], ["n", "No"]]} />
                        <Seg label="Exempt from the funding fee?" value={B.vaExempt ? "y" : "n"} onChange={(v) => set({ vaExempt: v === "y" })} options={[["n", "No"], ["y", "Yes (disability)"]]} />
                      </Grid>
                    )}
                  </>
                )}
              </Section>

              <Section title="Help with costs" sub="Seller credit, assistance and money already paid">
                <Seg label="Seller credit as" value={B.assistMode} onChange={(v) => set({ assistMode: v })} options={[["pct", "Percent"], ["amt", "Dollars"]]} />
                <Grid>
                  {B.assistMode === "pct" ? <Num label="Seller pays toward your costs" suffix="%" dec={2} max={20} value={B.assistPct} onChange={(n) => set({ assistPct: n })} /> : <Num label="Seller pays toward your costs" prefix="$" value={B.assistAmt} onChange={(n) => set({ assistAmt: n })} />}
                  <Num label="Down-payment assistance or grant" hint="Money from a program that lowers your cash" prefix="$" value={B.dpa} onChange={(n) => set({ dpa: n })} />
                </Grid>
                <Num label="Earnest money deposit" hint="Paid when the contract is signed. It counts toward your cash." prefix="$" value={B.earnest} onChange={(n) => set({ earnest: n })} />
              </Section>

              <Section title="Fees and details" sub="Already filled with typical amounts. Change anything you have a quote for." open={false}>
                <h4 className="sc-h">Lender</h4>
                <Grid>
                  <Num label="Discount points" suffix="%" dec={3} max={5} value={B.points} onChange={(n) => set({ points: n })} /><Num label="Origination fee" suffix="%" dec={3} max={5} value={B.origination} onChange={(n) => set({ origination: n })} />
                  <Num label="Appraisal" hint="Usually paid before closing" prefix="$" value={B.appraisal} onChange={(n) => set({ appraisal: n })} /><Num label="Credit report" prefix="$" value={B.creditReport} onChange={(n) => set({ creditReport: n })} />
                  <Num label="Document preparation" prefix="$" value={B.docPrep} onChange={(n) => set({ docPrep: n })} /><Num label="Underwriting" prefix="$" value={B.underwriting} onChange={(n) => set({ underwriting: n })} />
                  <Num label="Processing" prefix="$" value={B.processing} onChange={(n) => set({ processing: n })} /><Num label="Flood certification" prefix="$" value={B.flood} onChange={(n) => set({ flood: n })} />
                  <Num label="Tax service" prefix="$" value={B.taxService} onChange={(n) => set({ taxService: n })} /><Num label="Courier and wire" prefix="$" value={B.courier + B.wire} onChange={(n) => set({ courier: n, wire: 0 })} />
                </Grid>
                <h4 className="sc-h">Title and settlement</h4>
                <Grid>
                  <Num label="Owner's title insurance" hint="Estimated. Replace with the title company's quote." prefix="$" value={B.ownerTitle ?? estOwnerTitle(B.price)} onChange={(n) => set({ ownerTitle: n })} />
                  <Num label="Lender's title insurance" hint="Estimated" prefix="$" value={B.lenderTitle ?? estLenderTitle(B.price, buyerOut!.total)} onChange={(n) => set({ lenderTitle: n })} />
                  <Num label="Settlement or title services fee" prefix="$" value={B.settlementFee} onChange={(n) => set({ settlementFee: n })} /><Num label="Survey" prefix="$" value={B.survey} onChange={(n) => set({ survey: n })} />
                </Grid>
                <h4 className="sc-h">Taxes and recording {J && <span className="muted small">· {J.name}</span>}</h4>
                {J?.note && <p className="muted small">{J.note}</p>}
                <Grid>
                  <Num label="Transfer tax rate (all parts)" suffix="%" dec={3} value={B.xferRate ?? (J ? Number(rateAt(J.xfer, B.price).toFixed(3)) : 0)} blankZero={false} onChange={(n) => set({ xferRate: n })} />
                  <Num label="Recordation tax rate" suffix="%" dec={3} value={B.recRate ?? (J ? Number(rateAt(J.rec, B.price).toFixed(3)) : 0)} blankZero={false} onChange={(n) => set({ recRate: n })} />
                  <Num label="Buyer pays this share of transfer tax" suffix="%" max={100} value={B.buyerXferShare ?? J?.buyerXfer ?? 50} blankZero={false} onChange={(n) => set({ buyerXferShare: n })} />
                  <Num label="Buyer pays this share of recordation" suffix="%" max={100} value={B.buyerRecShare ?? J?.buyerRec ?? 50} blankZero={false} onChange={(n) => set({ buyerRecShare: n })} />
                  <Num label="Deed recording fee" prefix="$" value={B.deedFee} onChange={(n) => set({ deedFee: n })} /><Num label="Mortgage recording fee" prefix="$" value={B.mortFee} onChange={(n) => set({ mortFee: n })} />
                </Grid>
                <h4 className="sc-h">Inspections and other</h4>
                <Grid>
                  <Num label="Home inspection" prefix="$" value={B.inspection} onChange={(n) => set({ inspection: n })} /><Num label="Termite or pest" prefix="$" value={B.pest} onChange={(n) => set({ pest: n })} />
                  <Num label="Radon" prefix="$" value={B.radon} onChange={(n) => set({ radon: n })} /><Num label="Water test" prefix="$" value={B.water} onChange={(n) => set({ water: n })} />
                  <Num label="Septic" prefix="$" value={B.septic} onChange={(n) => set({ septic: n })} /><Num label="Attorney" prefix="$" value={B.attorney} onChange={(n) => set({ attorney: n })} />
                  <Num label="Home warranty" prefix="$" value={B.warranty} onChange={(n) => set({ warranty: n })} /><Num label="Notary" prefix="$" value={B.notary} onChange={(n) => set({ notary: n })} />
                  <Num label="HOA capital contribution" prefix="$" value={B.hoaCapital} onChange={(n) => set({ hoaCapital: n })} /><Num label="Condo move-in fee" prefix="$" value={B.moveIn} onChange={(n) => set({ moveIn: n })} />
                </Grid>
                <Extras list={B.extras} onChange={(l) => set({ extras: l })} noun="Fee" />
                <h4 className="sc-h">Insurance and escrow</h4>
                <Grid>
                  <Num label="Homeowner's insurance per year" hint={B.insIsEstimate !== false ? "A rough guess. Use your insurance quote." : undefined} prefix="$" value={B.insuranceYear} onChange={(n) => set({ insuranceYear: n, insIsEstimate: false })} />
                  <Num label="Tax months the lender collects" max={14} value={B.taxEscrowMonths} onChange={(n) => set({ taxEscrowMonths: n })} />
                  <Num label="Insurance months the lender collects" max={14} value={B.insuranceEscrowMonths} onChange={(n) => set({ insuranceEscrowMonths: n })} />
                  <Num label="Mortgage insurance months collected" max={14} value={B.miEscrowMonths} onChange={(n) => set({ miEscrowMonths: n })} />
                </Grid>
                {B.loan === "conv" && <Num label="Mortgage insurance (PMI), % per year" hint="Leave blank to use the estimate" suffix="%" dec={2} max={5} value={B.pmiOverride ?? 0} onChange={(n) => set({ pmiOverride: n || null })} />}
                <Seg label="Has the seller already paid this year's property tax?" value={B.sellerPaidTaxes ? "y" : "n"} onChange={(v) => set({ sellerPaidTaxes: v === "y" })} options={[["y", "Yes, you repay them"], ["n", "No"]]} />
              </Section>
            </>
          ) : (
            <>
              <Section title="The sale" sub="The property and the price">
                <Grid><Txt label="Seller name" value={S.seller} onChange={(v) => set({ seller: v })} /><Txt label="Property address" value={S.address} onChange={(v) => set({ address: v })} /></Grid>
                <Place s={S} set={set} />
                <Grid>
                  <Num label="Sale price" prefix="$" value={S.price} max={50_000_000} onChange={(n) => set({ price: n })} />
                  <label className="f">Settlement date<input type="date" value={S.closeDate} onChange={(e) => set({ closeDate: e.target.value })} /></label>
                </Grid>
                {S.state === "MD" && <Seg label="Is the buyer a first-time Maryland homebuyer?" value={S.buyerFirstTime ? "y" : "n"} onChange={(v) => set({ buyerFirstTime: v === "y" })} options={[["y", "Yes"], ["n", "No or not sure"]]} />}
                <Num label="I want to walk away with" hint="Optional. We'll show the sale price you need." prefix="$" value={S.targetNet} onChange={(n) => set({ targetNet: n })} />
              </Section>
              <Section title="What you owe" sub="Mortgage payoffs and liens">
                <Grid>
                  <Num label="First mortgage payoff" hint="From your lender's payoff statement" prefix="$" value={S.payoff1} onChange={(n) => set({ payoff1: n })} />
                  <Num label="Second mortgage or HELOC" prefix="$" value={S.payoff2} onChange={(n) => set({ payoff2: n })} />
                  <Num label="Other liens or judgments" prefix="$" value={S.payoffOther} onChange={(n) => set({ payoffOther: n })} />
                  <Num label="Payoff and release fees" prefix="$" value={S.payoffFees} onChange={(n) => set({ payoffFees: n })} />
                </Grid>
              </Section>
              <Section title="Selling costs" sub="Commission and what you give the buyer">
                <Grid>
                  <Num label="Listing agent commission" suffix="%" dec={3} max={10} blankZero={false} value={S.listPct} onChange={(n) => set({ listPct: n })} />
                  <Num label="Buyer's agent commission" suffix="%" dec={3} max={10} blankZero={false} value={S.buyerAgentPct} onChange={(n) => set({ buyerAgentPct: n })} />
                </Grid>
                <Seg label="Seller credit to the buyer as" value={S.assistMode} onChange={(v) => set({ assistMode: v })} options={[["pct", "Percent"], ["amt", "Dollars"]]} />
                {S.assistMode === "pct" ? <Num label="Seller credit toward the buyer's costs" suffix="%" dec={2} max={20} value={S.assistPct} onChange={(n) => set({ assistPct: n })} /> : <Num label="Seller credit toward the buyer's costs" prefix="$" value={S.assistAmt} onChange={(n) => set({ assistAmt: n })} />}
                <Grid>
                  <Num label="Annual property tax" hint={S.taxIsEstimate ? "A rough guess for the area. Use the tax bill if you have it." : "From the tax bill"} prefix="$" value={S.annualTax} onChange={(n) => set({ annualTax: n, taxIsEstimate: false })} />
                  <Seg label="Property tax for this year is" value={S.taxPaid} onChange={(v) => set({ taxPaid: v })} options={[["paid", "Already paid"], ["unpaid", "Not paid yet"]]} />
                </Grid>
              </Section>
              <Section title="Other costs and details" sub="Typical fees are filled in. Change anything you have a quote for." open={false}>
                <Grid>
                  <Num label="Brokerage transaction fee" prefix="$" value={S.brokerFee} onChange={(n) => set({ brokerFee: n })} /><Num label="Flat commission or fee" prefix="$" value={S.commissionFlat} onChange={(n) => set({ commissionFlat: n })} />
                  <Num label="Settlement or title services" prefix="$" value={S.settlementFee} onChange={(n) => set({ settlementFee: n })} /><Num label="Notary" prefix="$" value={S.notary} onChange={(n) => set({ notary: n })} />
                  <Num label="HOA or condo certifications" prefix="$" value={S.certs} onChange={(n) => set({ certs: n })} /><Num label="HOA transfer or capital fees" prefix="$" value={S.hoaFees} onChange={(n) => set({ hoaFees: n })} />
                  <Num label="Home warranty" prefix="$" value={S.warranty} onChange={(n) => set({ warranty: n })} /><Num label="Repairs and credits" prefix="$" value={S.repairs} onChange={(n) => set({ repairs: n })} />
                  <Num label="Pest inspection or treatment" prefix="$" value={S.pest} onChange={(n) => set({ pest: n })} /><Num label="Staging, cleaning and prep" prefix="$" value={S.staging} onChange={(n) => set({ staging: n })} />
                  <Num label="Other" prefix="$" value={S.other} onChange={(n) => set({ other: n })} />
                </Grid>
                <Extras list={S.extras} onChange={(l) => set({ extras: l })} noun="Cost" />
                <h4 className="sc-h">Taxes and recording {J && <span className="muted small">· {J.name}</span>}</h4>
                {J?.note && <p className="muted small">{J.note}</p>}
                <Grid>
                  <Num label="Transfer tax rate (all parts)" suffix="%" dec={3} blankZero={false} value={S.xferRate ?? (J ? Number(rateAt(J.xfer, S.price).toFixed(3)) : 0)} onChange={(n) => set({ xferRate: n })} />
                  <Num label="Recordation tax rate" suffix="%" dec={3} blankZero={false} value={S.recRate ?? (J ? Number(rateAt(J.rec, S.price).toFixed(3)) : 0)} onChange={(n) => set({ recRate: n })} />
                  <Num label="Seller pays this share of transfer tax" suffix="%" max={100} blankZero={false} value={S.sellerXferShare ?? (J ? 100 - J.buyerXfer : 50)} onChange={(n) => set({ sellerXferShare: n })} />
                  <Num label="Seller pays this share of recordation" suffix="%" max={100} blankZero={false} value={S.sellerRecShare ?? (J ? 100 - J.buyerRec : 50)} onChange={(n) => set({ sellerRecShare: n })} />
                </Grid>
              </Section>
            </>
          )}
        </div>

        <aside className="sc-report" id="sheet-report" aria-label="Your sheet">
          <div className="sc-reportbox">
            {buyer
              ? <BuyerReport i={B} o={buyerOut!} prepared={p.prepared} fileNumber={p.fileNumber} />
              : <SellerReport i={S} o={sellerOut!} prepared={p.prepared} fileNumber={p.fileNumber} scenarios={scen} needPrice={need} />}
          </div>
        </aside>
      </div>

      <div className="sc-bar noprint" role="region" aria-label="Summary">
        <div><span>{buyer ? "Cash at settlement" : "Estimated net"}</span><b>{usd(key, false)}</b></div>
        <a className="btn sm" href="#sheet-report">See the sheet</a>
        <button className="btn ghost sm" type="button" onClick={print}>Print or PDF</button>
      </div>
    </div>
  );
}
