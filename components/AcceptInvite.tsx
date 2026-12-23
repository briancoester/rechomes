"use client";
import { useState } from "react";

export default function AcceptInvite({ token, label }: { token: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function accept() {
    setBusy(true); setErr("");
    const res = await fetch("/api/invite/accept", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const json = await res.json();
    if (!res.ok) { setErr(json.error ?? "Something went wrong."); setBusy(false); return; }
    window.location.href = json.signInUrl;   // one-time link straight into their file
  }

  return (
    <>
      <button className="btn" onClick={accept} disabled={busy}>
        {busy ? "Opening…" : label ?? "Open my portal"}
      </button>
      <p className="err">{err}</p>
    </>
  );
}
