"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type PipeRow = {
  id: string; number: string; journey: string; journeyLabel: string; name: string; title: string;
  stageIndex: number; stages: [string, string][]; status: string; email: string | null; phone: string | null; sms: boolean;
  agent: string | null; upcoming: string | null; flags: string[]; wakes: string | null; lostReason: string | null; urgent: boolean;
};

const fmtPhone = (p: string | null) => { const d = (p || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ""; };

export default function PipelineList({ rows, view }: { rows: PipeRow[]; view: string }) {
  const [q, setQ] = useState("");
  const [j, setJ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const journeys = Array.from(new Map(rows.map((r) => [r.journey, r.journeyLabel])).entries());
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (!j || r.journey === j) &&
      (!t || [r.name, r.email, r.number, r.title, r.phone].some((x) => (x || "").toLowerCase().includes(t))));
  }, [rows, q, j]);

  return (
    <>
      <div className="row" style={{ gridTemplateColumns: journeys.length > 1 ? "2fr 1fr" : "1fr" }}>
        <input type="search" aria-label="Search files" placeholder="Search name, email, phone or file number" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginTop: 0 }} />
        {journeys.length > 1 && (
          <select aria-label="Filter by goal" value={j} onChange={(e) => setJ(e.target.value)} style={{ marginTop: 0 }}>
            <option value="">All goals</option>
            {journeys.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        )}
      </div>
      {shown.length === 0 && rows.length > 0 && <p className="muted">No files match that search.</p>}
      {shown.map((r) => <Card key={r.id} r={r} view={view} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
    </>
  );
}

function Card({ r, view, open, onToggle }: { r: PipeRow; view: string; open: boolean; onToggle: () => void }) {
  const router = useRouter();
  const [stage, setStage] = useState(String(r.stageIndex));
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const [note, setNote] = useState("");
  const [lostOpen, setLostOpen] = useState(false);
  const [reason, setReason] = useState("");
  const stageName = r.status === "lost" ? "Lost Client" : r.stages[Math.min(r.stageIndex, r.stages.length - 1)][0];

  async function call(url: string, body: any, tag: string, ok: string) {
    setBusy(tag); setErr(""); setDone("");
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy("");
    if (!res.ok) { setErr((await res.json().catch(() => ({}))).error ?? "That didn't go through."); return false; }
    setDone(ok); router.refresh(); return true;
  }
  const act = (action: string, payload: any, tag: string, ok: string) => call("/api/admin/file", { fileId: r.id, action, payload }, tag, ok);

  return (
    <div className="filecard pipe" data-j={r.journey} style={{ display: "block" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <Link href={`/admin/file/${r.id}`} style={{ color: "inherit", textDecoration: "none", flex: 1, minWidth: 0 }}>
          <span className="n">{r.number} · {r.journeyLabel}</span>
          <b>{r.name}</b>
          <span className="sub" style={{ display: "block" }}>{r.title} · {stageName}</span>
          <span className="sub" style={{ display: "block" }}>
            {r.agent ?? "No agent assigned"}{r.upcoming ? ` · ${r.upcoming}` : ""}
          </span>
          {r.wakes && <span className="sub" style={{ display: "block" }}>Wakes {r.wakes}</span>}
          {r.lostReason && <span className="sub" style={{ display: "block" }}>{r.lostReason}</span>}
          {view === "active" && r.flags.length > 0 && (
            <span className="chips" style={{ marginTop: 6 }}>
              {r.flags.map((x) => (
                <span key={x} className="tag" style={x.startsWith("Client waiting") || x === "Unassigned" ? { color: "var(--warn)", borderColor: "var(--warn)" } : undefined}>{x}</span>
              ))}
            </span>
          )}
        </Link>
        <button className="btn ghost sm" type="button" aria-expanded={open} onClick={onToggle}>{open ? "Close" : "Quick view"}</button>
      </div>

      {open && (
        <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 12 }} className="stack">
          <div>
            <p className="n" style={{ margin: 0 }}>Contact</p>
            <div className="actions" style={{ flexWrap: "wrap", marginTop: 6 }}>
              {r.phone && <a className="btn ghost sm" href={`tel:+1${r.phone.replace(/\D/g, "").slice(-10)}`}>Call {fmtPhone(r.phone)}</a>}
              {r.phone && r.sms && <a className="btn ghost sm" href={`sms:+1${r.phone.replace(/\D/g, "").slice(-10)}`}>Text</a>}
              {r.email && <a className="btn ghost sm" href={`mailto:${r.email}`}>Email</a>}
            </div>
            <p className="small" style={{ margin: "6px 0 0", wordBreak: "break-all" }}>
              {r.email}{r.phone ? ` · ${fmtPhone(r.phone)}` : " · No phone on file"}
            </p>
            {r.phone && !r.sms && <p className="muted small" style={{ margin: 0 }}>No text-message consent. Call or email instead.</p>}
          </div>

          {r.status === "active" || r.status === "won" ? (
            <div>
              <label className="f" style={{ marginTop: 0 }}>Stage
                <select value={stage} onChange={(e) => { setStage(e.target.value); setDone(""); }}>
                  {r.stages.map((s, i) => <option key={s[0]} value={i}>{i + 1}. {s[0]}</option>)}
                </select>
              </label>
              {Number(stage) !== r.stageIndex && (
                <div className="actions" style={{ marginTop: 8 }}>
                  <button className="btn sm" disabled={busy === "stage"} onClick={() => act("stage", { stageIndex: Number(stage) }, "stage", "Stage updated. The client was notified.")}>
                    {busy === "stage" ? "Updating…" : "Update stage"}
                  </button>
                  <span className="muted small">Posts an update in the client&apos;s thread.</span>
                </div>
              )}
            </div>
          ) : null}

          <div>
            <label className="f" style={{ marginTop: 0 }}>Quick internal note <span className="hint">Staff only</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Left a voicemail, call back Thursday" />
            </label>
            <button className="btn ghost sm" style={{ marginTop: 8 }} disabled={!note.trim() || busy === "note"}
              onClick={async () => { if (await call("/api/admin/notes", { fileId: r.id, body: note }, "note", "Note saved.")) setNote(""); }}>
              {busy === "note" ? "Saving…" : "Save note"}
            </button>
          </div>

          <div className="actions" style={{ flexWrap: "wrap" }}>
            {r.status === "active" && <button className="btn ghost sm" disabled={!!busy} onClick={() => act("snooze", {}, "snooze", "Snoozed for 90 days.")}>{busy === "snooze" ? "Snoozing…" : "Snooze 90 days"}</button>}
            {r.status === "active" && !lostOpen && <button className="btn ghost sm" onClick={() => setLostOpen(true)}>Mark lost…</button>}
            {r.status !== "active" && r.status !== "won" && <button className="btn ghost sm" disabled={!!busy} onClick={() => act("reopen", {}, "reopen", "File reopened.")}>{busy === "reopen" ? "Reopening…" : "Reopen file"}</button>}
            <Link className="btn sm" href={`/admin/file/${r.id}`}>Open full file</Link>
          </div>
          {lostOpen && (
            <div>
              <label className="f" style={{ marginTop: 0 }}>Why was it lost? <span className="hint">Optional. Never shown to the client.</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div className="actions" style={{ marginTop: 8 }}>
                <button className="btn ghost sm" onClick={() => setLostOpen(false)}>Cancel</button>
                <button className="btn sm" disabled={busy === "lost"} onClick={() => act("lost", { reason }, "lost", "Marked Lost Client.")}>{busy === "lost" ? "Saving…" : "Mark as Lost Client"}</button>
              </div>
            </div>
          )}
          <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
          {done && <p className="ok" role="status" style={{ margin: 0 }}>{done}</p>}
        </div>
      )}
    </div>
  );
}
