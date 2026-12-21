"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JOURNEYS, JOURNEY_KEYS } from "@/lib/framework";

export default function AddFileForm({ clientId, firstName, canAssign }: { clientId: string; firstName: string; canAssign: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [j, setJ] = useState(""); const [street, setStreet] = useState(""); const [city, setCity] = useState(""); const [state, setState] = useState(""); const [zip, setZip] = useState("");
  const [assign, setAssign] = useState(canAssign); const [email, setEmail] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [done, setDone] = useState<{ fileId: string; fileNumber: string; journey: string } | null>(null);

  async function go() {
    if (!j) return setErr("Pick a journey.");
    setBusy(true); setErr("");
    const res = await fetch("/api/admin/addfile", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, journey: j, prefill: { street, city, state, zip }, assignToMe: assign, emailClient: email }) });
    const json = await res.json().catch(() => ({})); setBusy(false);
    if (!res.ok) return setErr(json.error ?? "That didn't go through.");
    setDone(json); router.refresh();
  }

  if (done) return (
    <div className="card stack">
      <span className="status done">File {done.fileNumber} is open</span>
      <div className="actions" style={{ flexWrap: "wrap" }}>
        <Link className="btn" href={`/start/${done.journey}?file=${done.fileId}&back=${encodeURIComponent(`/admin/client/${clientId}`)}`}>Fill out {firstName}&apos;s information now</Link>
        <Link className="btn ghost" href={`/admin/file/${done.fileId}`}>Open the file</Link>
        <button className="btn ghost" onClick={() => { setDone(null); setJ(""); setOpen(false); }}>Done</button>
      </div>
    </div>
  );
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ Add another file for {firstName}</button>;
  return (
    <div className="card stack">
      <h2 style={{ margin: 0 }}>New file for {firstName}</h2>
      <label className="f" style={{ marginTop: 0 }}>Journey
        <select value={j} onChange={(e) => setJ(e.target.value)}><option value="">Choose one</option>
          {JOURNEY_KEYS.map((k) => <option key={k} value={k}>{JOURNEYS[k].label}</option>)}</select></label>
      {(j === "sell" || j === "listing") && (<>
        <label className="f" style={{ marginTop: 0 }}>Property address<input value={street} onChange={(e) => setStreet(e.target.value)} /></label>
        <div className="row3">
          <label className="f">City<input value={city} onChange={(e) => setCity(e.target.value)} /></label>
          <label className="f">State<input maxLength={2} value={state} onChange={(e) => setState(e.target.value)} /></label>
          <label className="f">ZIP<input inputMode="numeric" maxLength={5} value={zip} onChange={(e) => setZip(e.target.value)} /></label>
        </div></>)}
      {canAssign && <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={assign} onChange={(e) => setAssign(e.target.checked)} style={{ width: "auto" }} /> Assign this file to me</label>}
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} style={{ width: "auto" }} /> Email {firstName} that the new file is ready</label>
      <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      <div className="actions"><button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
        <button className="btn" disabled={busy} onClick={go}>{busy ? "Opening…" : "Open the file"}</button></div>
    </div>
  );
}
