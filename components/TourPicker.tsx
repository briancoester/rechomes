"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Day = { iso: string; label: string };
type Existing = { id: string; day: string; part: string; status: string };
const PARTS = [["morning", "Morning", "9am to 12pm"], ["afternoon", "Afternoon", "12pm to 4pm"], ["evening", "Evening", "4pm to 7pm"], ["all_day", "All day", "9am to 5pm"]] as const;
const label = (day: string, part: string, days: Day[]) => `${days.find((d) => d.iso === day)?.label ?? new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}, ${PARTS.find((p) => p[0] === part)?.[1].toLowerCase()}`;

export default function TourPicker({ token, days, existing, back, staffFileId }: { token: string; days: Day[]; existing: Existing[]; back?: string | null; staffFileId?: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);   // "2026-12-23|morning"
  const [emailClient, setEmailClient] = useState(true);
  const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState(0);
  const taken = new Map(existing.map((e) => [`${e.day}|${e.part}`, e.status]));
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  async function send() {
    setBusy(true); setErr("");
    const blocks = picked.map((k) => { const [day, part] = k.split("|"); return { day, part }; });
    const r = staffFileId
      ? await fetch("/api/admin/tours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "schedule", fileId: staffFileId, note, blocks, emailClient }) })
      : await fetch("/api/tours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, note, blocks }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "We couldn't send that. Please try again.");
    setDone(picked.length); setPicked([]); setNote("");
    // Sent from the portal or a file? Go straight back to it after a moment, so they see the confirmation.
    if (back) setTimeout(() => router.push(back), 1400); else router.refresh();
  }
  async function cancel(id: string) {
    setBusy(true); setErr("");
    const r = await fetch("/api/tours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, action: "cancel", id }) });
    setBusy(false);
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error || "We couldn't cancel that.");
    else router.refresh();
  }

  return (
    <div className="stack">
      {done > 0 && (
        <div className="card" role="status" style={{ borderColor: "var(--harbor)", borderWidth: 2 }}>
          <b>{staffFileId ? "Scheduled." : "Request sent."}</b>
          {staffFileId ? <p className="small" style={{ marginTop: 6 }}>{done === 1 ? "The block is" : `${done} blocks are`} saved on the file{emailClient ? " and the client was emailed" : ""}.</p> :
          <p className="small" style={{ marginTop: 6 }}>Your agent has {done === 1 ? "your block" : `your ${done} blocks`} and will reach out to set the actual tour times.{back ? " Taking you back now…" : " You can add more below."}</p>}
        </div>
      )}
      {existing.length > 0 && !staffFileId && (
        <div className="card">
          <h2>Your blocks</h2>
          <div className="stack" style={{ marginTop: 8 }}>
            {existing.map((e) => (
              <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span><b>{label(e.day, e.part, days.length ? days : [])}</b> <span className="tag">{e.status === "confirmed" ? "Confirmed" : "Requested"}</span></span>
                <button type="button" className="linkbtn" disabled={busy} onClick={() => cancel(e.id)}>Cancel</button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="stack">
        {days.map((d) => (
          <div key={d.iso} className="card" style={{ padding: "12px 14px" }}>
            <b>{d.label}</b>
            <div className="chips" role="group" aria-label={d.label}>
              {PARTS.map(([p, name, time]) => {
                const k = `${d.iso}|${p}`; const t = taken.get(k);
                return (
                  <button key={p} type="button" className="chip" disabled={!!t} aria-pressed={picked.includes(k)} onClick={() => toggle(k)}
                    style={{ flexDirection: "column", alignItems: "center", lineHeight: 1.2, minHeight: 52, minWidth: 96 }}>
                    <span>{name}</span><span style={{ fontSize: ".75rem", opacity: .75 }}>{t ? (t === "confirmed" ? "Confirmed" : "Requested") : time}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <label className="f" htmlFor="tour_note">Anything we should know? <span className="hint">Optional. Areas, must-see homes, who is coming.</span>
        <textarea id="tour_note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={800} />
      </label>
      {staffFileId && <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={emailClient} onChange={(e) => setEmailClient(e.target.checked)} style={{ width: "auto" }} /> Email the client that the block is confirmed</label>}
      {err && <p className="err" role="alert">{err}</p>}
      <button type="button" className="btn" disabled={busy || picked.length === 0} onClick={send}>
        {busy ? "Saving…" : picked.length ? `${staffFileId ? "Schedule" : "Request"} ${picked.length} block${picked.length > 1 ? "s" : ""}` : "Pick a day and time above"}
      </button>
    </div>
  );
}
