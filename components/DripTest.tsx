"use client";
import { useState } from "react";

export default function DripTest({ journey, step }: { journey: string; step: number }) {
  const [s, setS] = useState<"" | "busy" | "ok" | "err">(""); const [msg, setMsg] = useState("");
  async function go() {
    setS("busy");
    const r = await fetch("/api/admin/drip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ journey, step }) });
    setS(r.ok ? "ok" : "err"); if (!r.ok) setMsg((await r.json().catch(() => ({}))).error || "Didn't send.");
  }
  return <span><button type="button" className="btn ghost sm" disabled={s === "busy"} onClick={go}>{s === "ok" ? "Sent to you" : "Send me a test"}</button>{s === "err" && <span className="err small"> {msg}</span>}</span>;
}
