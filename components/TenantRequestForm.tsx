"use client";
import { useState } from "react";
import { SERVICES } from "@/lib/services";

const TENANT_SERVICES = SERVICES.filter((s) => ["repairs", "paint", "cleanout", "turnover"].includes(s.key));

export default function TenantRequestForm({ token, defaults }: { token: string; defaults: { name: string; email: string; phone: string } }) {
  const [service, setService] = useState("");
  const [f, setF] = useState(defaults);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState(false);
  async function send() {
    setBusy(true); setErr("");
    const r = await fetch("/api/tenant/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, service, note, ...f }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "That didn't go through. Please try again.");
    setDone(true);
  }
  if (done) return <div className="card"><h2>Request sent</h2><p>Thanks. Our team has it and will contact you with next steps. You'll get a confirmation email if you gave us an address.</p></div>;
  return (
    <div className="card stack">
      <div className="chips" role="group" aria-label="What do you need?">
        {TENANT_SERVICES.map((s) => <button key={s.key} type="button" className="chip" aria-pressed={service === s.key} onClick={() => setService(s.key)}>{s.label}</button>)}
      </div>
      <label className="f">What's going on? <span className="hint">optional, but it helps</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where in the home, what you've noticed, best times to come by…" /></label>
      <label className="f">Your name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>
      <div className="row">
        <label className="f">Phone<input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></label>
        <label className="f">Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></label>
      </div>
      <button type="button" className="btn" disabled={!service || !f.name.trim() || busy} onClick={send}>{busy ? "Sending…" : "Send request"}</button>
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}
