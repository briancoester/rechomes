"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export type OfferDoc = { id: string; name: string };
export type Offer = {
  id: string; received_on: string; buyer_name: string | null; buyer_agent: string | null; amount: number; financing: string | null;
  emd: number | null; emd_due_days: number | null; closing_date: string | null; inspection_days: number | null; financing_days: number | null;
  appraisal_contingency: boolean | null; sale_contingency: boolean | null; seller_concessions: number | null; expires_at: string | null;
  status: string; notes: string | null; client_emailed_at: string | null; docs: OfferDoc[];
};

const STATUS: Record<string, string> = { received: "Received", countered: "Countered", accepted: "Accepted", rejected: "Rejected", withdrawn: "Withdrawn", expired: "Expired" };
const FIN = ["Cash", "Conventional", "FHA", "VA", "USDA", "Other"];
const usd = (n: number | null) => (n === null || n === undefined ? "" : "$" + Math.round(Number(n)).toLocaleString());
const day = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const yn = (v: boolean | null) => (v === null ? "" : v ? "Yes" : "No");
const empty = { received_on: new Date().toLocaleDateString("en-CA"), buyer_name: "", buyer_agent: "", amount: "", financing: "", emd: "", emd_due_days: "", closing_date: "",
  inspection_days: "", financing_days: "", appraisal_contingency: "", sale_contingency: "", seller_concessions: "", expires_at: "", notes: "" };

export default function AdminOffers({ fileId, offers, clientName }: { fileId: string; offers: Offer[]; clientName: string }) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const picker = useRef<HTMLInputElement>(null);
  const addTo = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ ...empty });
  const [files, setFiles] = useState<File[]>([]);
  const [sendMail, setSendMail] = useState(true); const [line, setLine] = useState("");
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function attach(offerId: string, list: File[]) {
    let n = 0;
    for (const file of list) {
      const path = `${fileId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\- ]/g, "_")}`;
      const up = await supabase.storage.from("documents").upload(path, file);
      if (up.error) { setErr(`${file.name} didn't upload. ${up.error.message}`); continue; }
      const ins = await supabase.from("documents").insert({ file_id: fileId, folder: "Offers", name: file.name, storage_path: path, content_type: file.type, size_bytes: file.size, offer_id: offerId });
      if (ins.error) { setErr(`${file.name} uploaded but couldn't be saved.`); continue; }
      n++;
    }
    return n;
  }
  async function call(body: any) {
    const r = await fetch("/api/admin/offers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error ?? "That didn't go through."); return null; }
    return j;
  }

  async function save() {
    setErr(""); setOk("");
    if (!Number(f.amount)) return setErr("Enter the offer amount.");
    setBusy("save");
    const j = await call({ action: "create", offer: f });
    if (!j) return setBusy("");
    const n = files.length ? await attach(j.id, files) : 0;
    let mailed = false;
    if (sendMail) mailed = !!(await call({ action: "send", offerId: j.id, message: line }));
    setBusy(""); setOk(`Offer saved${n ? ` with ${n} document${n > 1 ? "s" : ""}` : ""}${mailed ? `, and a summary was emailed to ${clientName}` : ""}.`);
    setF({ ...empty }); setFiles([]); setLine(""); setOpen(false); router.refresh();
  }
  async function more(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []); const id = addTo.current;
    if (!list.length || !id) return;
    setBusy("add" + id); setErr(""); const n = await attach(id, list); setBusy("");
    if (n) setOk(`${n} document${n > 1 ? "s" : ""} added.`);
    if (picker.current) picker.current.value = ""; router.refresh();
  }
  async function openDoc(id: string) {
    const { data: d } = await supabase.from("documents").select("storage_path").eq("id", id).single();
    if (!d) return;
    const { data } = await supabase.storage.from("documents").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function email(id: string, again: boolean) {
    if (again && !confirm(`Email ${clientName} this offer again?`)) return;
    setBusy("m" + id); setErr(""); setOk("");
    if (await call({ action: "send", offerId: id })) { setOk(`Summary emailed to ${clientName}.`); router.refresh(); }
    setBusy("");
  }
  async function status(id: string, s: string) { setBusy("s" + id); if (await call({ action: "status", offerId: id, status: s })) router.refresh(); setBusy(""); }
  async function remove(id: string) {
    if (!confirm("Remove this offer from the log? Its documents stay in storage.")) return;
    setBusy("d" + id); if (await call({ action: "delete", offerId: id })) router.refresh(); setBusy("");
  }

  const live = offers.filter((o) => ["received", "countered", "accepted"].includes(o.status));
  const top = live.length ? Math.max(...live.map((o) => Number(o.amount))) : 0;
  const L = (label: string, v: string) => (v ? <span style={{ display: "block" }}><span className="muted">{label}: </span>{v}</span> : null);

  return (
    <div className="stack">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Offers{offers.length ? ` (${offers.length})` : ""}</h2>
        {!open && <button className="btn sm" onClick={() => { setOpen(true); setOk(""); }}>+ Log an offer</button>}
      </div>
      <p className="muted small" style={{ margin: 0 }}>A permanent log of every offer on this home, kept apart from general documents.</p>
      <input ref={picker} type="file" multiple hidden onChange={more} />

      {open && (
        <div className="card stack" style={{ background: "var(--surface)" }}>
          <div className="row">
            <label className="f" style={{ marginTop: 0 }}>Offer amount<input inputMode="decimal" placeholder="525000" value={f.amount} onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="f" style={{ marginTop: 0 }}>Date received<input type="date" value={f.received_on} onChange={(e) => set("received_on", e.target.value)} /></label>
          </div>
          <div className="row">
            <label className="f">Buyer name<input value={f.buyer_name} onChange={(e) => set("buyer_name", e.target.value)} /></label>
            <label className="f">Buyer&apos;s agent<input value={f.buyer_agent} onChange={(e) => set("buyer_agent", e.target.value)} placeholder="Name and brokerage" /></label>
          </div>
          <div className="row">
            <label className="f">Closing date<input type="date" value={f.closing_date} onChange={(e) => set("closing_date", e.target.value)} /></label>
            <label className="f">Financing<select value={f.financing} onChange={(e) => set("financing", e.target.value)}><option value="">Choose</option>{FIN.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <div className="row">
            <label className="f">Earnest money deposit (EMD)<input inputMode="decimal" value={f.emd} onChange={(e) => set("emd", e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="f">EMD due within (days)<input inputMode="numeric" value={f.emd_due_days} onChange={(e) => set("emd_due_days", e.target.value.replace(/\D/g, ""))} /></label>
          </div>
          <div className="row">
            <label className="f">Inspection period (days)<input inputMode="numeric" value={f.inspection_days} onChange={(e) => set("inspection_days", e.target.value.replace(/\D/g, ""))} /></label>
            <label className="f">Financing contingency (days)<input inputMode="numeric" value={f.financing_days} onChange={(e) => set("financing_days", e.target.value.replace(/\D/g, ""))} /></label>
          </div>
          <div className="row">
            <label className="f">Appraisal contingency<select value={f.appraisal_contingency} onChange={(e) => set("appraisal_contingency", e.target.value)}><option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select></label>
            <label className="f">Home-sale contingency<select value={f.sale_contingency} onChange={(e) => set("sale_contingency", e.target.value)}><option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select></label>
          </div>
          <div className="row">
            <label className="f">Seller concessions ($)<input inputMode="decimal" value={f.seller_concessions} onChange={(e) => set("seller_concessions", e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="f">Offer expires<input type="datetime-local" value={f.expires_at} onChange={(e) => set("expires_at", e.target.value)} /></label>
          </div>
          <label className="f">Notes <span className="hint">Staff only. Never sent to {clientName}.</span><textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Escalation clause, rent-back, inspections waived, anything else" /></label>
          <div>
            <button type="button" className="btn ghost sm" onClick={() => { addTo.current = null; const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.onchange = () => setFiles((x) => [...x, ...Array.from(i.files ?? [])]); i.click(); }}>+ Attach the offer and addenda</button>
            {files.map((x, n) => <p key={n} className="small" style={{ margin: "4px 0 0" }}>{x.name} <button type="button" className="linkbtn" onClick={() => setFiles((l) => l.filter((_, k) => k !== n))}>remove</button></p>)}
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={sendMail} onChange={(e) => setSendMail(e.target.checked)} style={{ width: "auto" }} /> Email {clientName} a summary of this offer, with a link to view and download it</label>
          {sendMail && <label className="f" style={{ marginTop: 0 }}>A line from you <span className="hint">Optional. Shown at the top of the email.</span><textarea rows={2} value={line} onChange={(e) => setLine(e.target.value)} placeholder="Good news, we have a strong offer. Let's talk tonight." /></label>}
          <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
          <div className="actions"><button className="btn ghost" onClick={() => { setOpen(false); setErr(""); }}>Cancel</button>
            <button className="btn" disabled={busy === "save"} onClick={save}>{busy === "save" ? "Saving…" : sendMail ? "Save and email" : "Save offer"}</button></div>
        </div>
      )}
      {!open && err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
      {ok && <p className="ok" role="status" style={{ margin: 0 }}>{ok}</p>}

      {offers.length === 0 && !open && <p className="muted" style={{ margin: 0 }}>No offers logged yet.</p>}
      {offers.map((o) => (
        <div key={o.id} className="card" style={{ padding: "14px 16px", ...(o.status === "accepted" ? { borderColor: "var(--harbor)" } : {}) }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
            <div>
              <b style={{ fontSize: "1.3rem" }}>{usd(o.amount)}</b>
              {Number(o.amount) === top && live.length > 1 && o.status !== "accepted" && <span className="tag" style={{ marginLeft: 8 }}>Highest</span>}
              <span className="muted small" style={{ display: "block" }}>{day(o.received_on)}{o.buyer_name ? ` · ${o.buyer_name}` : ""}</span>
            </div>
            <select aria-label="Offer status" value={o.status} disabled={busy === "s" + o.id} onChange={(e) => status(o.id, e.target.value)} style={{ width: "auto", marginTop: 0 }}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="small" style={{ marginTop: 8, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "2px 16px" }}>
            {L("Closing", day(o.closing_date))}
            {L("Financing", o.financing ?? "")}
            {L("EMD", o.emd !== null ? `${usd(o.emd)}${o.emd_due_days ? `, due in ${o.emd_due_days} days` : ""}` : "")}
            {L("Inspection", o.inspection_days !== null ? `${o.inspection_days} days` : "")}
            {L("Financing contingency", o.financing_days !== null ? `${o.financing_days} days` : "")}
            {L("Appraisal contingency", yn(o.appraisal_contingency))}
            {L("Home-sale contingency", yn(o.sale_contingency))}
            {L("Seller concessions", usd(o.seller_concessions))}
            {L("Buyer's agent", o.buyer_agent ?? "")}
            {L("Expires", o.expires_at ? new Date(o.expires_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "")}
          </div>
          {o.notes && <p className="small" style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>{o.notes}</p>}
          <div className="actions" style={{ flexWrap: "wrap", marginTop: 10 }}>
            {o.docs.map((d) => <button key={d.id} type="button" className="btn ghost sm" onClick={() => openDoc(d.id)}>{d.name}</button>)}
            <button type="button" className="btn ghost sm" disabled={busy === "add" + o.id} onClick={() => { addTo.current = o.id; picker.current?.click(); }}>{busy === "add" + o.id ? "Uploading…" : "+ Add documents"}</button>
            <button type="button" className="btn ghost sm" disabled={busy === "m" + o.id} onClick={() => email(o.id, !!o.client_emailed_at)}>{busy === "m" + o.id ? "Sending…" : o.client_emailed_at ? `Emailed ${day(o.client_emailed_at)}. Send again` : `Email ${clientName}`}</button>
            <button type="button" className="btn ghost sm" disabled={busy === "d" + o.id} onClick={() => remove(o.id)}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  );
}
