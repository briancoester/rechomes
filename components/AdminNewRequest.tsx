"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SERVICES } from "@/lib/services";

/** Staff open a service request for the client from the file, with an optional quote sent right away. */
export default function AdminNewRequest({ fileId, clientName }: { fileId: string; clientName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [service, setService] = useState("");
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [quoteNote, setQuoteNote] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  async function save() {
    setBusy(true); setErr("");
    const res = await fetch("/api/admin/services", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", fileId, service, note, amount, quoteNote }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(j.error ?? "That didn't save."); return; }
    setOpen(false); setService(""); setNote(""); setAmount(""); setQuoteNote(""); router.refresh();
  }

  if (!open) return <button type="button" className="btn ghost" onClick={() => setOpen(true)}>+ New service request</button>;
  return (
    <div className="stack" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, marginTop: 8 }}>
      <b>New request for {clientName}</b>
      <div className="chips" role="group" aria-label="Service">
        {SERVICES.map((s) => (
          <button key={s.key} type="button" className="chip" aria-pressed={service === s.key} onClick={() => setService(s.key)}>{s.label}</button>
        ))}
      </div>
      <label className="f">Details <span className="hint">optional</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What needs doing, access, timing…" /></label>
      <label className="f">Quote amount <span className="hint">optional. Add one to email the client the quote now</span>
        <input inputMode="numeric" autoComplete="off" placeholder="$" value={amount ? "$" + Number(amount).toLocaleString("en-US") : ""}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} /></label>
      {amount && <label className="f">Quote note <span className="hint">optional</span>
        <input value={quoteNote} onChange={(e) => setQuoteNote(e.target.value)} /></label>}
      <p className="muted small" style={{ margin: 0 }}>The team, the owner and the primary tenant are emailed when this is created.{amount ? " The owner also gets the quote." : ""}</p>
      <div className="actions">
        <button type="button" className="btn" disabled={!service || busy} onClick={save}>{busy ? "Saving…" : amount ? "Create and send quote" : "Create request"}</button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}
