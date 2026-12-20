"use client";
import { useState } from "react";
import { CHECKIN_STATUS } from "@/lib/checkinStatus";

type Props = { token?: string; fileId?: string; goal: string; status: string; snoozedUntil: string | null; lastCheckin: string | null; first?: boolean };
const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

/** Where do things stand? Used on the signed email page and inside the client's file. */
export default function CheckinForm({ token, fileId, goal, status, snoozedUntil, lastCheckin }: Props) {
  const [state, setState] = useState(status);
  const [until, setUntil] = useState(snoozedUntil);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function send(action: string, extra: Record<string, string> = {}, tag = action) {
    setBusy(tag); setErr(""); setMsg("");
    const r = await fetch("/api/checkin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, fileId, action, ...extra }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setErr(j.error || "That didn't go through. Please try again.");
    if (action === "snooze") { setState("dormant"); setUntil(j.until); setMsg("Done. We'll check in again in 90 days."); }
    else if (action === "resume") { setState("active"); setUntil(null); setMsg("Welcome back. Your file is active again."); }
    else { setState("active"); setUntil(null); setPick(""); setNote(""); setMsg("Thanks. Your team has your update."); }
  }

  if (state === "lost") return <p className="muted">This file is closed. Message us anytime if your plans change.</p>;

  return (
    <div className="stack">
      {state === "dormant" ? (
        <>
          <p>Your {goal} file is paused{until ? ` until ${fmt(until)}` : ""}. We won&apos;t check in until then.</p>
          <button className="btn" disabled={!!busy} onClick={() => send("resume")}>{busy === "resume" ? "Reopening…" : "Pick it back up now"}</button>
        </>
      ) : (
        <>
          {lastCheckin && <p className="muted small" style={{ margin: 0 }}>Last update: {lastCheckin}</p>}
          <button className="btn" disabled={!!busy} onClick={() => send("ok")}>{busy === "ok" ? "Saving…" : "Still on track. Nothing has changed"}</button>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="f" style={{ fontWeight: 600 }}>Something changed?</legend>
            <div className="chips" role="group" aria-label="Where things stand">
              {Object.entries(CHECKIN_STATUS).filter(([k]) => k !== "on_track").map(([k, l]) => (
                <button key={k} type="button" aria-pressed={pick === k} className="chip" onClick={() => setPick(k)}>{l}</button>
              ))}
            </div>
            {pick && (
              <>
                <label className="f">Anything we should know? <span className="hint">Optional</span>
                  <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <button className="btn ghost" style={{ marginTop: 10 }} disabled={!!busy} onClick={() => send("update", { status: pick, note }, "update")}>
                  {busy === "update" ? "Sending…" : "Send my update"}
                </button>
              </>
            )}
          </fieldset>
          <button className="linkbtn" style={{ paddingLeft: 0 }} disabled={!!busy} onClick={() => send("snooze")}>
            {busy === "snooze" ? "Snoozing…" : "Not right now. Snooze for 90 days"}
          </button>
        </>
      )}
      <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      {msg && <p className="ok" role="status" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
