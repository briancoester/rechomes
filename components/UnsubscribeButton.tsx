"use client";
import { useState } from "react";

export default function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "off" | "on" | "err">("idle");
  async function go(resubscribe: boolean) {
    setState("busy");
    const r = await fetch("/api/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, resubscribe }) });
    setState(r.ok ? (resubscribe ? "on" : "off") : "err");
  }
  if (state === "off") return <div className="stack"><p><b>Done.</b> You won't get the home tips emails any more.</p><button type="button" className="btn ghost" onClick={() => go(true)}>Changed my mind, turn them back on</button></div>;
  if (state === "on") return <p><b>Welcome back.</b> The home tips emails are on again.</p>;
  return (
    <div className="stack">
      <button type="button" className="btn" disabled={state === "busy"} onClick={() => go(false)}>Unsubscribe from home tips</button>
      {state === "err" && <p className="err" role="alert">That didn't work. Please try again.</p>}
    </div>
  );
}
