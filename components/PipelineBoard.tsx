"use client";
import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { sheetKindFor, SHEET_CREATE } from "@/lib/calc/kinds";

export type PipeRow = {
  id: string; number: string; journey: string; journeyLabel: string; name: string; title: string;
  createdAt: string; updatedAt: string; stageIndex: number; stageName: string; stages: [string, string][];
  status: string; email: string | null; phone: string | null; sms: boolean; agent: string | null;
  flags: string[]; urgent: boolean; loanOfficer?: string | null; agentId: string | null; clientId: string; clientFiles: number; profilePct: number; wakes: string | null; lostReason: string | null;
};
export type Metrics = {
  open: number; new30: number; newPrev30: number; attention: number; tourWaiting: number; won90: number;
  responseHours: number | null; byJourney: { key: string; label: string; open: number }[]; openRequests: number; newRequests: number;
};

type Tab = "mine" | "open" | "attention" | "unassigned" | "snoozed" | "won" | "lost" | "all";
const TABS: [Tab, string][] = [["mine", "My files"], ["open", "Open"], ["attention", "Needs attention"], ["unassigned", "Unassigned"], ["snoozed", "Snoozed"], ["won", "Closed"], ["lost", "Lost"], ["all", "All"]];
type SortKey = "number" | "created" | "name" | "journey" | "stage" | "agent" | "updated";

const DAY = 86_400_000;
const fmtPhone = (p: string | null) => { const d = (p || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ""; };
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit", timeZone: "America/New_York" });
const ago = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / DAY); return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d}d ago`; };
const csv = (v: string | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const hours = (h: number | null) => (h === null ? "No data yet" : h < 1 ? "Under 1 hour" : h < 48 ? `${Math.round(h)} hours` : `${(h / 24).toFixed(1)} days`);

export default function PipelineBoard({ rows, metrics, meId, canAssign }: { rows: PipeRow[]; metrics: Metrics; meId: string; canAssign: boolean }) {
  const [tab, setTab] = useState<Tab>(() => (rows.some((r) => r.status === "active" && r.agentId === meId) ? "mine" : "open"));
  const [q, setQ] = useState(""); const [j, setJ] = useState(""); const [st, setSt] = useState(""); const [ag, setAg] = useState(""); const [age, setAge] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "updated", dir: -1 });
  const [limit, setLimit] = useState(50); const [open, setOpen] = useState<string | null>(null);

  const inTab = (r: PipeRow, t: Tab) =>
    t === "all" ? true : t === "mine" ? r.status === "active" && r.agentId === meId : t === "unassigned" ? r.status === "active" && !r.agentId : t === "open" ? r.status === "active" : t === "attention" ? r.status === "active" && r.urgent
    : t === "snoozed" ? r.status === "dormant" : t === "won" ? r.status === "won" : r.status === "lost";
  const counts = useMemo(() => Object.fromEntries(TABS.map(([t]) => [t, rows.filter((r) => inTab(r, t)).length])) as Record<Tab, number>, [rows]);
  const agents = useMemo(() => Array.from(new Set(rows.map((r) => r.agent).filter(Boolean) as string[])).sort(), [rows]);
  const journeys = useMemo(() => Array.from(new Map(rows.map((r) => [r.journey, r.journeyLabel])).entries()), [rows]);
  const stageList = useMemo(() => (j ? rows.find((r) => r.journey === j)?.stages.map((s) => s[0]) ?? [] : []), [rows, j]);

  const base = useMemo(() => {
    const t = q.trim().toLowerCase(); const since = age ? Date.now() - Number(age) * DAY : 0;
    return rows.filter((r) => inTab(r, tab) && (!j || r.journey === j) && (!st || r.stageName === st)
      && (!ag || (ag === "_none" ? !r.agent : r.agent === ag)) && (!since || new Date(r.createdAt).getTime() >= since)
      && (!t || [r.name, r.email, r.phone, r.number, r.title, r.agent].some((x) => (x || "").toLowerCase().includes(t))));
  }, [rows, tab, q, j, st, ag, age]);

  const shown = useMemo(() => {
    const val = (r: PipeRow): string | number => ({ number: r.number, created: r.createdAt, name: r.name.toLowerCase(), journey: r.journeyLabel,
      stage: r.stageIndex, agent: (r.agent ?? "~").toLowerCase(), updated: r.updatedAt })[sort.k];
    return [...base].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [base, sort]);

  const stageMix = useMemo(() => (j ? stageList.map((s) => [s, base.filter((r) => r.stageName === s).length] as [string, number]) : []), [base, stageList, j]);
  const filtered = !!(q || j || st || ag || age);
  const clear = () => { setQ(""); setJ(""); setSt(""); setAg(""); setAge(""); };
  const pick = (t: Tab, jj = "") => { setTab(t); setJ(jj); setSt(""); setLimit(50); };
  const head = (k: SortKey, label: string, cls = "") => (
    <th className={cls} aria-sort={sort.k === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort((s) => ({ k, dir: s.k === k ? ((-s.dir) as 1 | -1) : 1 }))}>{label}{sort.k === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}</button>
    </th>);

  function exportCsv() {
    const lines = [["File", "Created", "Client", "Email", "Phone", "Journey", "Stage", "Status", "Agent"].join(",")].concat(
      shown.map((r) => [r.number, fmtDate(r.createdAt), r.name, r.email, fmtPhone(r.phone), r.journeyLabel, r.stageName, r.status, r.agent ?? ""].map(csv).join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `pipeline-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }
  const delta = metrics.new30 - metrics.newPrev30;

  return (
    <div className="stack">
      <div className="kpis">
        <button type="button" className="kpi" onClick={() => pick("open")}><span>Open files</span><b>{metrics.open}</b><em>Active right now</em></button>
        <button type="button" className="kpi" onClick={() => { pick("all"); setAge("30"); }}><span>New, last 30 days</span><b>{metrics.new30}</b>
          <em>{delta === 0 ? "Same as the 30 days before" : `${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)} vs the 30 days before`}</em></button>
        <button type="button" className={"kpi" + (metrics.attention ? " warn" : "")} onClick={() => pick("attention")}><span>Needs attention</span><b>{metrics.attention}</b><em>Unassigned, client waiting or quiet 7+ days</em></button>
        <Link href="/admin/requests" className={"kpi" + (metrics.newRequests ? " warn" : "")}><span>Service requests</span><b>{metrics.openRequests}</b><em>{metrics.newRequests ? `${metrics.newRequests} waiting for a quote` : "None waiting"}</em></Link>
        <div className="kpi static"><span>Tour blocks to answer</span><b>{metrics.tourWaiting}</b><em>Clients who asked for tours</em></div>
        <div className="kpi static"><span>First response time</span><b style={{ fontSize: "1.25rem" }}>{hours(metrics.responseHours)}</b><em>Average, files opened in the last 30 days</em></div>
        <div className="kpi static"><span>Closed, last 90 days</span><b>{metrics.won90}</b><em>Closed files</em></div>
      </div>

      <div className="card" style={{ padding: "12px 14px" }}>
        <div className="small" style={{ fontWeight: 700, marginBottom: 8 }}>Open files by journey</div>
        <div className="chips" role="group" aria-label="Open files by journey">
          {metrics.byJourney.map((m) => (
            <button key={m.key} type="button" className={"chip" + (j === m.key && tab === "open" ? " on" : "")} onClick={() => pick("open", j === m.key && tab === "open" ? "" : m.key)}>{m.label} <b>{m.open}</b></button>
          ))}
        </div>
        {stageMix.length > 0 && (
          <>
            <div className="small" style={{ fontWeight: 700, margin: "12px 0 8px" }}>Where they are in {journeys.find((x) => x[0] === j)?.[1]?.toLowerCase()}</div>
            <div className="chips" role="group" aria-label="By stage">
              {stageMix.map(([s, n]) => <button key={s} type="button" className={"chip" + (st === s ? " on" : "")} onClick={() => setSt(st === s ? "" : s)}>{s} <b>{n}</b></button>)}
            </div>
          </>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <nav className="seg tabs" aria-label="File views">
          {TABS.map(([t, label]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => pick(t, j)}>{label} <span className="muted">{counts[t]}</span></button>)}
        </nav>
        <span style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn ghost sm" onClick={exportCsv} disabled={!shown.length}>Export</button>
          <Link className="btn sm" href="/admin/new">+ New file</Link>
        </span>
      </div>

      <div className="filters">
        <input type="search" aria-label="Search files" placeholder="Search name, email, phone, file number or agent" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Journey" value={j} onChange={(e) => { setJ(e.target.value); setSt(""); }}><option value="">All journeys</option>{journeys.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select aria-label="Stage" value={st} onChange={(e) => setSt(e.target.value)} disabled={!j}><option value="">{j ? "All stages" : "Pick a journey for stages"}</option>{stageList.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Agent" value={ag} onChange={(e) => setAg(e.target.value)}><option value="">All agents</option><option value="_none">Unassigned</option>{agents.map((a) => <option key={a}>{a}</option>)}</select>
        <select aria-label="Created" value={age} onChange={(e) => setAge(e.target.value)}><option value="">Any date created</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
      </div>
      <p className="muted small" style={{ margin: 0 }}>{shown.length} file{shown.length === 1 ? "" : "s"}{filtered ? " match your filters." : "."} {filtered && <button type="button" className="linkbtn" onClick={clear}>Clear filters</button>}</p>

      {shown.length === 0 ? <div className="card"><p className="muted" style={{ margin: 0 }}>{rows.length ? "No files match. Try clearing a filter." : "No files yet. Add the first one."}</p></div> : (
        <div className="ptable-wrap">
          <table className="ptable">
            <thead><tr>
              {head("number", "File")}{head("created", "Created")}{head("name", "Client")}{head("journey", "Journey")}{head("stage", "Stage")}
              <th>Contact</th>{head("agent", "Agent")}{head("updated", "Last activity")}<th><span className="sr-only">Open</span></th>
            </tr></thead>
            <tbody>
              {shown.slice(0, limit).map((r) => (
                <Fragment key={r.id}>
                  <tr className={r.urgent && r.status === "active" ? "hot" : ""}>
                    <td data-l="File"><Link href={`/admin/file/${r.id}`} className="mono">{r.number}</Link></td>
                    <td data-l="Created">{fmtDate(r.createdAt)}</td>
                    <td data-l="Client"><Link href={`/admin/file/${r.id}`} className="who"><b>{r.name}{r.clientFiles > 1 && <span className="tag" style={{ marginLeft: 6, display: "inline-block" }}>{r.clientFiles} files</span>}</b><span>{r.title}</span></Link></td>
                    <td data-l="Journey"><span className="jt" data-j={r.journey}>{r.journeyLabel}</span></td>
                    <td data-l="Stage">
                      {r.status === "dormant" ? <span><b>Snoozed</b><span className="sub">wakes {r.wakes}</span></span>
                        : r.status === "lost" ? <span><b>Lost</b><span className="sub">{r.lostReason ?? ""}</span></span>
                        : r.status === "won" ? <b>Closed</b>
                        : <span className="stg"><b>{r.stageName}</b><span className="pbar" aria-hidden="true"><i style={{ width: `${Math.round(((r.stageIndex + 1) / r.stages.length) * 100)}%` }} /></span></span>}
                    </td>
                    <td data-l="Contact" className="contact">
                      {r.phone ? <a href={`tel:+1${r.phone.replace(/\D/g, "").slice(-10)}`}>{fmtPhone(r.phone)}</a> : <span className="muted">No phone</span>}
                      {r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}
                    </td>
                    <td data-l="Agent">{r.agent ?? <span className="tag warnt">Unassigned</span>}</td>
                    <td data-l="Last activity">
                      <span>{ago(r.updatedAt)}</span>
                      {r.status === "active" && r.flags.filter((x) => x !== "Unassigned").map((x) => <span key={x} className={"tag" + (x.startsWith("Client waiting") ? " warnt" : "")}>{x}</span>)}
                    </td>
                    <td className="act"><span><Link className="btn sm" href={`/admin/file/${r.id}`}>Open</Link><button type="button" className="btn ghost sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Close" : "Quick"}</button></span></td>
                  </tr>
                  {open === r.id && <tr className="qrow"><td colSpan={9}><QuickPanel r={r} meId={meId} canAssign={canAssign} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > limit && <button type="button" className="btn ghost" onClick={() => setLimit(limit + 50)}>Show 50 more ({shown.length - limit} left)</button>}
      <p className="muted small" style={{ margin: 0 }}><Link href="/admin/email">Check email delivery</Link> &nbsp;·&nbsp; <Link href="/admin/drip">Education emails</Link> &nbsp;·&nbsp; <Link href="/admin/requests">Service requests</Link></p>
    </div>
  );
}

function QuickPanel({ r, meId, canAssign }: { r: PipeRow; meId: string; canAssign: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState(String(r.stageIndex)); const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [done, setDone] = useState("");
  const [note, setNote] = useState(""); const [lostOpen, setLostOpen] = useState(false); const [reason, setReason] = useState("");
  async function call(url: string, body: any, tag: string, ok: string) {
    setBusy(tag); setErr(""); setDone("");
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy("");
    if (!res.ok) { setErr((await res.json().catch(() => ({}))).error ?? "That didn't go through."); return false; }
    setDone(ok); router.refresh(); return true;
  }
  const act = (action: string, payload: any, tag: string, ok: string) => call("/api/admin/file", { fileId: r.id, action, payload }, tag, ok);
  const digits = (r.phone || "").replace(/\D/g, "").slice(-10);
  return (
    <div className="stack" style={{ padding: "6px 4px" }}>
      <div className="actions" style={{ flexWrap: "wrap" }}>
        {digits && <a className="btn ghost sm" href={`tel:+1${digits}`}>Call</a>}
        {digits && r.sms && <a className="btn ghost sm" href={`sms:+1${digits}`}>Text</a>}
        {r.email && <a className="btn ghost sm" href={`mailto:${r.email}`}>Email</a>}
        {digits && !r.sms && <span className="muted small">No text consent. Call or email.</span>}
        {r.status !== "lost" && <Link className="btn sm" href={`/start/${r.journey}?file=${r.id}&back=${encodeURIComponent("/admin")}`}>{r.profilePct >= 100 ? "Edit profile answers" : `Fill out profile (${r.profilePct}%)`}</Link>}
        {sheetKindFor(r.journey) && <Link className="btn ghost sm" href={`/sheet/${r.id}/${sheetKindFor(r.journey)}`}>{SHEET_CREATE[sheetKindFor(r.journey)!]}</Link>}
        <Link className="btn ghost sm" href={`/admin/client/${r.clientId}`}>Client profile{r.clientFiles > 1 ? ` (${r.clientFiles} files)` : " · add a file"}</Link>
        {(r.journey === "buy" || r.journey === "finance") && <span className="muted small" style={{ alignSelf: "center" }}>Loan officer: <b>{r.loanOfficer ?? "none yet"}</b></span>}
        {canAssign && r.status === "active" && r.agentId !== meId && <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => act("assign", { professionalId: meId, role: "agent" }, "assign", "Assigned to you.")}>{busy === "assign" ? "Assigning…" : "Assign to me"}</button>}
      </div>
      {(r.status === "active" || r.status === "won") && (
        <div>
          <label className="f" style={{ marginTop: 0 }}>Stage
            <select value={stage} onChange={(e) => { setStage(e.target.value); setDone(""); }}>{r.stages.map((s, i) => <option key={s[0]} value={i}>{i + 1}. {s[0]}</option>)}</select>
          </label>
          {Number(stage) !== r.stageIndex && (
            <div className="actions" style={{ marginTop: 8 }}>
              <button className="btn sm" disabled={busy === "stage"} onClick={() => act("stage", { stageIndex: Number(stage) }, "stage", "Stage updated. The client was notified.")}>{busy === "stage" ? "Updating…" : "Update stage"}</button>
              <span className="muted small">Posts an update in the client&apos;s thread.</span>
            </div>
          )}
        </div>
      )}
      <div>
        <label className="f" style={{ marginTop: 0 }}>Quick internal note <span className="hint">Staff only</span>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Left a voicemail, call back Thursday" /></label>
        <button className="btn ghost sm" style={{ marginTop: 8 }} disabled={!note.trim() || busy === "note"} onClick={async () => { if (await call("/api/admin/notes", { fileId: r.id, body: note }, "note", "Note saved.")) setNote(""); }}>{busy === "note" ? "Saving…" : "Save note"}</button>
      </div>
      <div className="actions" style={{ flexWrap: "wrap" }}>
        {r.status === "active" && <button className="btn ghost sm" disabled={!!busy} onClick={() => act("snooze", {}, "snooze", "Snoozed for 90 days.")}>{busy === "snooze" ? "Snoozing…" : "Snooze 90 days"}</button>}
        {r.status === "active" && !lostOpen && <button className="btn ghost sm" onClick={() => setLostOpen(true)}>Mark lost…</button>}
        {r.status !== "active" && r.status !== "won" && <button className="btn ghost sm" disabled={!!busy} onClick={() => act("reopen", {}, "reopen", "File reopened.")}>{busy === "reopen" ? "Reopening…" : "Reopen file"}</button>}
      </div>
      {lostOpen && (
        <div>
          <label className="f" style={{ marginTop: 0 }}>Why was it lost? <span className="hint">Optional. Never shown to the client.</span><input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <div className="actions" style={{ marginTop: 8 }}>
            <button className="btn ghost sm" onClick={() => setLostOpen(false)}>Cancel</button>
            <button className="btn sm" disabled={busy === "lost"} onClick={() => act("lost", { reason }, "lost", "Marked Lost Client.")}>{busy === "lost" ? "Saving…" : "Mark as Lost Client"}</button>
          </div>
        </div>
      )}
      <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>
      {done && <p className="ok" role="status" style={{ margin: 0 }}>{done}</p>}
    </div>
  );
}
