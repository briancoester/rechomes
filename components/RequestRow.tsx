"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_LABEL, money, serviceLabel } from "@/lib/services";

export type AdminReq = {
  id: string; service: string; note: string | null; status: string; quote_amount: number | string | null; quote_note: string | null;
  created_at: string; file_id: string | null; file_number: string | null; client: string; email: string | null; phone: string | null; address: string | null;
};
const fmtPhone = (p: string | null) => { const d = (p || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ""; };
const ago = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000); return d < 1 ? "today" : d === 1 ? "1 day ago" : `${d} days ago`; };

/** One request in the staff queue: contact the client, send a quote, move it along. */
export default function RequestRow({ r, showClient = true }: { r: AdminReq; showClient?: boolean }) {
  const router = useRouter();
  const [quoting, setQuoting] = useState(false);
  const [amount, setAmount] = useState(r.quote_amount ? String(r.quote_amount) : "");
  const [note, setNote] = useState(r.quote_note ?? "");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const closed = ["done", "declined", "cancelled"].includes(r.status);
  const tel = (r.phone || "").replace(/\D/g, "").slice(-10);

  async function send(body: Record<string, unknown>, tag: string) {
    setBusy(tag); setErr("");
    const res = await fetch("/api/admin/services", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, ...body }) });
    setBusy("");
    if (!res.ok) { setErr((await res.json().catch(() => ({}))).error ?? "That didn't go through."); return false; }
    router.refresh(); return true;
  }

  return (
    <div className="card" style={{ opacity: closed ? 0.7 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <b style={{ fontSize: "1.05rem" }}>{serviceLabel(r.service)}{showClient ? ` · ${r.client}` : ""}</b>
        <span className="tag" style={r.status === "new" ? { color: "var(--warn)", borderColor: "var(--warn)" } : undefined}>{STATUS_LABEL[r.status] ?? r.status}</span>
      </div>
      <p className="muted small" style={{ margin: "2px 0" }}>
        {ago(r.created_at)}{r.address ? ` · ${r.address}` : ""}{r.file_number ? ` · ${r.file_number}` : " · Not tied to a file"}
      </p>
      {r.note && <p className="small" style={{ margin: "6px 0" }}>“{r.note}”</p>}
      {r.quote_amount != null && <p className="small" style={{ margin: "4px 0" }}>Quote: <b>{money(r.quote_amount)}</b>{r.quote_note ? ` · ${r.quote_note}` : ""}</p>}

      {showClient && (
        <div className="actions" style={{ flexWrap: "wrap", marginTop: 6 }}>
          {tel.length === 10 && <a className="btn ghost sm" href={`tel:+1${tel}`}>Call {fmtPhone(r.phone)}</a>}
          {r.email && <a className="btn ghost sm" href={`mailto:${r.email}`}>Email</a>}
          {r.file_id && <Link className="btn ghost sm" href={`/admin/file/${r.file_id}`}>Open file</Link>}
        </div>
      )}

      {!closed && (
        <div className="actions" style={{ flexWrap: "wrap", marginTop: 8 }}>
          {!quoting && <button className="btn sm" onClick={() => setQuoting(true)}>{r.quote_amount != null ? "Update quote" : "Send quote"}</button>}
          {r.status === "accepted" && <button className="btn ghost sm" disabled={!!busy} onClick={() => send({ action: "status", status: "scheduled" }, "sch")}>Mark scheduled</button>}
          {["accepted", "scheduled"].includes(r.status) && <button className="btn ghost sm" disabled={!!busy} onClick={() => send({ action: "status", status: "done" }, "done")}>Mark done</button>}
          <button className="linkbtn" disabled={!!busy} onClick={() => send({ action: "status", status: "cancelled" }, "cx")}>Cancel</button>
        </div>
      )}
      {closed && r.status !== "done" && <button className="linkbtn" style={{ paddingLeft: 0 }} disabled={!!busy} onClick={() => send({ action: "status", status: "new" }, "re")}>Reopen</button>}

      {quoting && (
        <div style={{ marginTop: 10 }}>
          <label className="f" style={{ marginTop: 0 }}>Quote amount ($)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1,850" />
          </label>
          <label className="f">What it covers <span className="hint">Optional. Goes in the email.</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Two coats, walls and trim, 3 bedrooms. Scheduled within a week." />
          </label>
          <div className="actions" style={{ marginTop: 8 }}>
            <button className="btn ghost sm" onClick={() => setQuoting(false)}>Cancel</button>
            <button className="btn sm" disabled={busy === "q" || !amount.trim()} onClick={async () => { if (await send({ action: "quote", amount, note }, "q")) setQuoting(false); }}>
              {busy === "q" ? "Sending…" : "Email quote to client"}
            </button>
          </div>
        </div>
      )}
      <p className="err" role="alert" style={{ margin: "6px 0 0" }}>{err}</p>
    </div>
  );
}
