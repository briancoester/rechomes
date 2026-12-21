"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type TourRow = { id: string; day: string; part: string; status: string; note: string | null; text: string };

/** Tour blocks the client asked for. Confirm or say it will not work; the client is emailed either way. */
export default function AdminTours({ rows }: { rows: TourRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  async function act(id: string, action: "confirm" | "decline") {
    setBusy(id); setErr("");
    const r = await fetch("/api/admin/tours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
    setBusy("");
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error || "That didn't save. Try again."); else router.refresh();
  }
  if (rows.length === 0) return <p className="muted">No tour blocks yet. The client gets a tour invitation every 14 days while the file is active.</p>;
  return (
    <div className="stack" style={{ marginTop: 8 }}>
      {rows.map((r) => (
        <div key={r.id} className="card" style={{ padding: "10px 14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span><b>{r.text}</b> <span className="tag">{r.status === "confirmed" ? "Confirmed" : r.status === "requested" ? "Needs confirming" : r.status === "declined" ? "Declined" : "Cancelled"}</span></span>
            {["requested", "confirmed"].includes(r.status) && (
              <span style={{ display: "flex", gap: 8 }}>
                {r.status === "requested" && <button type="button" className="btn sm" disabled={!!busy} onClick={() => act(r.id, "confirm")}>Confirm</button>}
                <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => act(r.id, "decline")}>Can&apos;t do this time</button>
              </span>
            )}
          </div>
          {r.note && <p className="small muted" style={{ margin: "6px 0 0" }}>{r.note}</p>}
        </div>
      ))}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
