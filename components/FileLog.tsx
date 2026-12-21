"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type LogEntry = { id: string; kind: "message_out" | "message_in" | "note" | "system" | "ai"; who: string; at: string; body: string };

const LABEL: Record<LogEntry["kind"], string> = { message_out: "Message to client", message_in: "From the client", note: "Internal note", system: "System", ai: "REC assistant" };
const stamp = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

/** One log for the file: everything said to or by the client, and every internal note. Who, what and when. */
export default function FileLog({ fileId, entries, clientName }: { fileId: string; entries: LogEntry[]; clientName: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"message" | "note">("message");
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [show, setShow] = useState<"all" | "messages" | "notes">("all");

  async function send() {
    setBusy(true); setErr(""); setOk("");
    const res = mode === "message"
      ? await fetch("/api/admin/file", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, action: "message", payload: { body: text } }) })
      : await fetch("/api/admin/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, body: text }) });
    setBusy(false);
    if (!res.ok) return setErr((await res.json().catch(() => ({}))).error ?? "That didn't go through.");
    setText(""); setOk(mode === "message" ? `Sent to ${clientName} and logged.` : "Note saved to the log."); router.refresh();
  }
  const list = entries.filter((e) => show === "all" ? true : show === "notes" ? e.kind === "note" : e.kind !== "note");

  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>Messages &amp; notes ({entries.length})</h2>
      <nav className="seg" aria-label="What are you writing" style={{ alignSelf: "flex-start" }}>
        <button type="button" aria-pressed={mode === "message"} onClick={() => setMode("message")}>Message {clientName}</button>
        <button type="button" aria-pressed={mode === "note"} onClick={() => setMode("note")}>Internal note</button>
      </nav>
      <p className="muted small" style={{ margin: 0 }}>
        {mode === "message" ? `${clientName} sees this in their file and gets it by email. It is added to the log below.` : `Staff only. ${clientName} never sees notes. The office and assigned agent are emailed, and it is added to the log below.`}
      </p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label={mode === "message" ? "Message" : "Note"}
        placeholder={mode === "message" ? "Write as yourself" : "What happened on the call, what to watch for"} />
      <div className="actions" style={{ alignItems: "center" }}>
        <button className="btn" disabled={!text.trim() || busy} onClick={send}>{busy ? "Saving…" : mode === "message" ? "Send message" : "Save note"}</button>
        {ok && <span className="ok" role="status">{ok}</span>}
      </div>
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}

      <div className="chips" role="group" aria-label="Filter the log" style={{ marginTop: 4 }}>
        {([["all", "All"], ["messages", "Messages"], ["notes", "Notes"]] as const).map(([k, l]) => (
          <button key={k} type="button" className={"chip" + (show === k ? " on" : "")} onClick={() => setShow(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0 && <p className="muted" style={{ margin: 0 }}>Nothing here yet.</p>}
      <ul className="logl">
        {list.map((e) => (
          <li key={e.id} className={e.kind}>
            <div className="meta"><b>{e.who}</b><span className="tag">{LABEL[e.kind]}</span><time dateTime={e.at}>{stamp(e.at)}</time></div>
            <p>{e.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
