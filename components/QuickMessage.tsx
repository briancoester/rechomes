"use client";
import { useState } from "react";

/** A small "send a message" box for the portal summary. It posts to the same thread as the file page. */
export default function QuickMessage({ fileId, who }: { fileId: string; who: string }) {
  const [open, setOpen] = useState(false); const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState("");
  async function send() {
    if (!body.trim() || busy) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, body }) });
    setBusy(false);
    if (!r.ok) return setErr("That didn't send. Please try again.");
    setBody(""); setSent(true); setOpen(false);
  }
  if (!open)
    return <button type="button" className="btn ghost sm" onClick={() => { setOpen(true); setSent(false); }}>{sent ? "Message sent. Send another" : `Message ${who}`}</button>;
  return (
    <div style={{ flexBasis: "100%" }}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={`Write to ${who}`} aria-label={`Message ${who}`} style={{ width: "100%", minHeight: 80 }} autoFocus />
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions" style={{ marginTop: 8 }}>
        <button type="button" className="btn sm" disabled={busy || !body.trim()} onClick={send}>{busy ? "Sending…" : "Send"}</button>
        <button type="button" className="linkbtn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
