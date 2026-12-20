"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SERVICES, STATUS_LABEL, money, serviceLabel, OPEN_STATUSES, type Req } from "@/lib/services";

const ICON: Record<string, React.ReactNode> = {
  paint: <><rect x="4" y="3" width="14" height="6" rx="1" /><path d="M18 6h2v5h-9v3" /><rect x="9" y="14" width="4" height="7" /></>,
  cleanout: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  repairs: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
  turnover: <path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5" />,
  lender: <path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18" />,
  title: <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4" />,
  rental_help: <path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6" />,
};

type FileOpt = { id: string; label: string };

/** One tap sends the request. Details are optional and come after. Used on every file and in the portal. */
export default function ServiceRequests({ fileId, files, requests }: { fileId?: string; files?: FileOpt[]; requests: Req[] }) {
  const router = useRouter();
  const [target, setTarget] = useState(fileId ?? files?.[0]?.id ?? "");
  const [busy, setBusy] = useState("");
  const [just, setJust] = useState<{ id: string; service: string; existing: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState("");

  async function call(body: Record<string, unknown>, tag: string) {
    setBusy(tag); setErr("");
    const r = await fetch("/api/services", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) { setErr(j.error || "That didn't go through. Please try again."); return null; }
    return j;
  }

  async function tap(service: string) {
    setSaved(""); setNote("");
    const j = await call({ action: "create", service, fileId: fileId ?? (target || undefined) }, service);
    if (j) { setJust({ id: j.id, service, existing: !!j.existing }); router.refresh(); }
  }

  const shown = requests.filter((r) => (fileId ? r.file_id === fileId : true));
  const open = (k: string) => shown.some((r) => r.service === k && OPEN_STATUSES.includes(r.status));

  return (
    <div className="stack" id="services" style={{ scrollMarginTop: 12 }}>
      <h2>Request a service</h2>
      <p className="muted small" style={{ margin: 0 }}>One tap and our team gets right on it. We&apos;ll send you a quote. No obligation.</p>

      {!fileId && files && files.length > 1 && (
        <label className="f" style={{ marginTop: 0 }}>For which property?
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {files.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            <option value="">Not for a specific property</option>
          </select>
        </label>
      )}
      {!fileId && files && files.length === 1 && <p className="muted small" style={{ margin: 0 }}>For: {files[0].label}</p>}

      <div className="tiles" role="group" aria-label="Services">
        {SERVICES.map((s) => (
          <button key={s.key} type="button" className="tile" disabled={!!busy} aria-pressed={open(s.key)} onClick={() => tap(s.key)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICON[s.key]}</svg>
            <b>{s.label}</b>
            <span>{busy === s.key ? "Sending…" : open(s.key) ? "Requested ✓" : s.desc}</span>
          </button>
        ))}
      </div>
      <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>

      {just && (
        <div className="card" role="status" style={{ background: "var(--harbor-soft)" }}>
          <b>{just.existing ? `You've already asked for ${serviceLabel(just.service).toLowerCase()}.` : `Request sent: ${serviceLabel(just.service)}.`}</b>
          <p className="small" style={{ margin: "4px 0" }}>We&apos;re on it and will send your quote shortly.</p>
          {saved ? <p className="ok small" style={{ margin: 0 }}>{saved}</p> : (
            <>
              <label className="f" style={{ marginTop: 6 }}>Anything we should know? <span className="hint">Optional</span>
                <textarea rows={3} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rooms, timing, access instructions…" />
              </label>
              <button className="btn ghost sm" style={{ marginTop: 8 }} disabled={!note.trim() || busy === "note"}
                onClick={async () => { if (await call({ action: "note", id: just.id, note }, "note")) { setSaved("Thanks. Details sent to our team."); router.refresh(); } }}>
                {busy === "note" ? "Sending…" : "Send details"}
              </button>
            </>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <div className="stack">
          <h3 style={{ fontSize: "1rem" }}>Your requests</h3>
          {shown.map((r) => (
            <div key={r.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <b>{serviceLabel(r.service)}</b>
                <span className="tag">{STATUS_LABEL[r.status] ?? r.status}</span>
              </div>
              <p className="muted small" style={{ margin: "2px 0" }}>{new Date(r.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}{r.note ? ` · ${r.note}` : ""}</p>
              {r.status === "quoted" && (
                <div style={{ marginTop: 8 }}>
                  <p style={{ margin: 0, fontSize: "1.3rem", fontWeight: 700 }}>{money(r.quote_amount)}</p>
                  {r.quote_note && <p className="small" style={{ margin: "4px 0" }}>{r.quote_note}</p>}
                  <div className="actions" style={{ marginTop: 8 }}>
                    <button className="btn sm" disabled={!!busy} onClick={async () => { if (await call({ action: "accept", id: r.id }, r.id)) router.refresh(); }}>Accept quote</button>
                    <button className="btn ghost sm" disabled={!!busy} onClick={async () => { if (await call({ action: "decline", id: r.id }, r.id)) router.refresh(); }}>No thanks</button>
                  </div>
                </div>
              )}
              {["new", "quoted"].includes(r.status) && (
                <button className="linkbtn" style={{ paddingLeft: 0 }} disabled={!!busy} onClick={async () => { if (await call({ action: "cancel", id: r.id }, r.id)) router.refresh(); }}>Cancel request</button>
              )}
              {r.status === "accepted" && <p className="muted small" style={{ margin: "6px 0 0" }}>Accepted. We&apos;ll be in touch to schedule.</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
