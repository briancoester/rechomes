import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";
import { reengageDueFiles } from "@/lib/reengage";
import PipelineList, { type PipeRow } from "@/components/PipelineList";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const ago = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY);

const VIEWS = { active: "Active", snoozed: "Snoozed", lost: "Lost" } as const;
type View = keyof typeof VIEWS;

export default async function AdminHome({ searchParams }: { searchParams: { view?: string } }) {
  const me = await requireStaff();
  const supabase = supabaseServer();
  const view: View = searchParams.view === "snoozed" || searchParams.view === "lost" ? searchParams.view : "active";

  // Backstop for the daily job: anyone whose snooze has ended wakes up the next time the office looks.
  try { await reengageDueFiles(); } catch (e) { console.error("reengage sweep failed", e); }

  // RLS does the scoping: office sees everything, an agent sees only assigned files.
  const { data: files } = await supabase
    .from("files")
    .select(`id, file_number, journey, stage_index, steps_done, status, snoozed_until, lost_reason, data, created_at, updated_at,
             profiles:owner_id (first_name, last_name, email, phone, sms_consent),
             assignments!left (role, released_at, profiles:professional_id (first_name, last_name)),
             messages (author_kind, created_at),
             appointments (title, starts_at, status)`)
    .in("status", view === "active" ? ["active", "won"] : view === "snoozed" ? ["dormant"] : ["lost"])
    .order("updated_at", { ascending: false })
    .limit(100);

  const list = files ?? [];
  const { count: openRequests } = await supabase.from("service_requests").select("id", { count: "exact", head: true }).in("status", ["new", "quoted", "accepted", "scheduled"]);
  const { count: newRequests } = await supabase.from("service_requests").select("id", { count: "exact", head: true }).eq("status", "new");

  const rows = list.map((f: any) => {
    const J = JOURNEYS[f.journey];
    const msgs = (f.messages ?? []).slice().sort(
      (a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at));
    const lastClient = msgs.find((m: any) => m.author_kind === "client");
    const lastPro = msgs.find((m: any) => m.author_kind === "professional");
    const assigned = (f.assignments ?? []).find((a: any) => !a.released_at);
    const upcoming = (f.appointments ?? [])
      .filter((a: any) => ["scheduled", "confirmed"].includes(a.status) && new Date(a.starts_at) > new Date())
      .sort((a: any, b: any) => +new Date(a.starts_at) - +new Date(b.starts_at))[0];

    const flags: string[] = [];
    if (!assigned) flags.push("Unassigned");
    if (lastClient && (!lastPro || new Date(lastClient.created_at) > new Date(lastPro.created_at))) {
      const d = ago(lastClient.created_at);
      flags.push(d >= 2 ? `Client waiting ${d}d` : "Client waiting");
    }
    if (f.steps_done < J.steps.length) flags.push(`Profile ${Math.round(f.steps_done / J.steps.length * 100)}%`);
    if (ago(f.updated_at) >= 7) flags.push(`Quiet ${ago(f.updated_at)}d`);

    // Rank: unassigned and waiting clients first, then stalled, then everything else.
    const urgency = (!assigned ? 100 : 0) + (flags.some((x) => x.startsWith("Client waiting")) ? 50 : 0) +
                    (ago(f.updated_at) >= 7 ? 10 : 0);

    return { f, J, assigned, upcoming, flags, urgency };
  }).sort((a, b) => b.urgency - a.urgency);

  const needsAttention = rows.filter((r) => r.urgency > 0);

  return (
    <div className="stack">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h1>Client files</h1>
        <Link className="btn sm" href="/admin/new">+ Add a file</Link>
      </div>
      <Link href="/admin/requests" className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", textDecoration: "none", color: "inherit", padding: "12px 16px", ...(newRequests ? { borderColor: "var(--warn)" } : {}) }}>
        <span><b>Service requests</b><span className="muted small" style={{ display: "block" }}>
          {openRequests ? `${openRequests} open${newRequests ? ` · ${newRequests} waiting for a quote` : ""}` : "None open"}</span></span>
        <span className="tag">Open</span>
      </Link>
      <p className="muted small" style={{ margin: 0 }}><Link href="/admin/email">Check email delivery</Link> &nbsp;·&nbsp; <Link href="/admin/drip">Education emails</Link></p>
      <nav className="seg" aria-label="File views" style={{ alignSelf: "flex-start" }}>
        {(Object.keys(VIEWS) as View[]).map((k) => (
          <Link key={k} href={k === "active" ? "/admin" : `/admin?view=${k}`} aria-current={view === k ? "page" : undefined}
            style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "8px 14px", textDecoration: "none",
              color: view === k ? "var(--harbor)" : "var(--ink)", background: view === k ? "var(--harbor-soft)" : "none",
              fontWeight: view === k ? 600 : 400, borderLeft: k === "active" ? 0 : "1px solid var(--line)" }}>
            {VIEWS[k]}
          </Link>
        ))}
      </nav>
      <p className="muted small">
        {view === "active"
          ? <>{me.first_name}, you have {rows.length} active file{rows.length === 1 ? "" : "s"}
              {needsAttention.length ? ` · ${needsAttention.length} need attention` : " · all current"}.</>
          : view === "snoozed"
            ? <>{rows.length} snoozed file{rows.length === 1 ? "" : "s"}. Each wakes up after 90 days, and we email the client and the office.</>
            : <>{rows.length} file{rows.length === 1 ? "" : "s"} marked Lost Client.</>}
      </p>

      {rows.length === 0 && (
        <div className="card">
          <h2>{view === "active" ? "No files yet" : view === "snoozed" ? "Nothing snoozed" : "No lost files"}</h2>
          {view === "active" && <>
            <p className="muted">Add your first file and we&apos;ll email the client a link to their portal.</p>
            <Link className="btn" href="/admin/new" style={{ marginTop: 12 }}>+ Add a file</Link></>}
        </div>
      )}

      <PipelineList view={view} rows={rows.map(({ f, J, assigned, upcoming, flags, urgency }): PipeRow => {
        const owner: any = f.profiles;
        const pro: any = assigned?.profiles;
        return {
          id: f.id, number: f.file_number, journey: f.journey, journeyLabel: J.label,
          name: `${owner?.first_name ?? ""} ${owner?.last_name ?? ""}`.trim() || owner?.email || "Client",
          title: fileTitle(f), stageIndex: Math.min(f.stage_index, J.stages.length - 1),
          stages: J.stages as [string, string][], status: f.status,
          email: owner?.email ?? null, phone: owner?.phone ?? null, sms: !!owner?.sms_consent,
          agent: pro ? `${pro.first_name} ${pro.last_name ?? ""}`.trim() : null,
          upcoming: upcoming ? `${upcoming.title} ${new Date(upcoming.starts_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : null,
          flags, urgent: urgency > 0,
          wakes: f.status === "dormant" && f.snoozed_until ? new Date(f.snoozed_until).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null,
          lostReason: f.status === "lost" ? f.lost_reason ?? null : null,
        };
      })} />
    </div>
  );
}
