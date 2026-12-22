"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Msg = { id: string; author_kind: string; body: string; created_at?: string; name?: string };
const stamp = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");

const WHO: Record<string, string> = {
  client: "You", ai: "REC assistant", professional: "Your agent", system: "REC team",
};

export default function Thread({ fileId, messages }: { fileId: string; messages: Msg[] }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function send() {
    if (!body.trim() || busy) return;
    setBusy(true);
    await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, body }),
    });
    setBody(""); setBusy(false);
    router.refresh();
  }

  return (
    <>
      <h2>Messages</h2>
      <p className="muted small">Your agent and the REC team see this thread. Ask anything.</p>
      <div className="thread">
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.author_kind}`}>
            <span className="who">{m.author_kind === "client" ? "You" : m.author_kind === "professional" && m.name ? m.name : (WHO[m.author_kind] ?? "REC")}{m.created_at ? ` · ${stamp(m.created_at)}` : ""}</span>
            {m.body.split(/(https:\/\/[^\s]+)/g).map((part, i) => /^https:\/\//.test(part)
              ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "underline", wordBreak: "break-all" }}>{part}</a> : part)}
          </div>
        ))}
      </div>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message" />
      <div className="actions" style={{ marginTop: 10 }}>
        <button className="btn" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send"}</button>
      </div>
      <p className="disclaim">
        Answers from the REC assistant are general guidance, not legal, tax, or financial advice.
        Your agent and the appropriate licensed professionals advise on your specific transaction.
      </p>
    </>
  );
}
