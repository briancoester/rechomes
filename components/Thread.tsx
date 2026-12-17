"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Msg = { id: string; author_kind: string; body: string };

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
            <span className="who">{WHO[m.author_kind] ?? "REC"}</span>
            {m.body}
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
