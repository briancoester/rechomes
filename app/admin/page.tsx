import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";
import { reengageDueFiles } from "@/lib/reengage";
import PipelineBoard, { type PipeRow, type Metrics } from "@/components/PipelineBoard";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const journeyNames: Record<string, string> = { buy: "Buy", sell: "Sell", rent: "Rent", finance: "Finance", listing: "List a rental" };
const ago = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY);

export default async function AdminHome() {
  const me = await requireStaff();
  const supabase = supabaseServer();

  // Backstop for the daily job: anyone whose snooze has ended wakes up the next time the office looks.
  try { await reengageDueFiles(); } catch (e) { console.error("reengage sweep failed", e); }

  // RLS does the scoping: office sees everything, an agent sees only assigned files.
  const todayET = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const [{ data: files }, { data: msgs }, { data: tours }, { count: openRequests }, { count: newRequests }, { data: activeTours }, { data: renewals }] = await Promise.all([
    supabase.from("files")
      .select(`id, file_number, journey, stage_index, steps_done, status, snoozed_until, lost_reason, data, created_at, updated_at,
               owner_id,
               profiles:owner_id (first_name, last_name, email, phone, sms_consent),
               assignments!left (role, released_at, professional_id, profiles:professional_id (first_name, last_name))`)
      .order("created_at", { ascending: false }).limit(1000),
    supabase.from("messages").select("file_id, author_kind, created_at").in("author_kind", ["client", "professional"])
      .order("created_at", { ascending: false }).limit(8000),
    supabase.from("tour_blocks").select("file_id").eq("status", "requested").gte("day", todayET),
    supabase.from("service_requests").select("id", { count: "exact", head: true }).in("status", ["new", "quoted", "accepted", "scheduled"]),
    supabase.from("service_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("tour_blocks").select("file_id").in("status", ["requested", "confirmed"]).gte("day", todayET),
    supabase.from("lease_terms").select("file_id, renewal_date").not("renewal_date", "is", null).lte("renewal_date", new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10)),
  ]);

  const byFile = new Map<string, { lastClient?: string; lastPro?: string; firstPro?: string }>();
  for (const m of msgs ?? []) {   // newest first
    const e = byFile.get(m.file_id) ?? {};
    if (m.author_kind === "client" && !e.lastClient) e.lastClient = m.created_at;
    if (m.author_kind === "professional") { if (!e.lastPro) e.lastPro = m.created_at; e.firstPro = m.created_at; }
    byFile.set(m.file_id, e);
  }
  const toured = new Set((activeTours ?? []).map((t: any) => t.file_id));
  const renewalBy = new Map<string, string>((renewals ?? []).map((r: any) => [r.file_id, r.renewal_date]));
  const tourFiles = new Set((tours ?? []).map((t: any) => t.file_id));

  const perClient = new Map<string, number>();
  for (const f of files ?? []) perClient.set((f as any).owner_id, (perClient.get((f as any).owner_id) ?? 0) + 1);
  const rows = (files ?? []).map((f: any): PipeRow & { _u: number } => {
    const J = JOURNEYS[f.journey];
    const owner: any = f.profiles;
    const live = (f.assignments ?? []).filter((a: any) => !a.released_at);
    const assigned = live.find((a: any) => a.role === "agent") ?? live.find((a: any) => !["loan_officer", "staff"].includes(a.role));
    const loA: any = live.find((a: any) => a.role === "loan_officer");
    const pro: any = assigned?.profiles;
    const m = byFile.get(f.id) ?? {};
    const flags: string[] = [];
    if (!assigned) flags.push("Unassigned");
    if (m.lastClient && (!m.lastPro || new Date(m.lastClient) > new Date(m.lastPro))) { const d = ago(m.lastClient); flags.push(d >= 2 ? `Client waiting ${d}d` : "Client waiting"); }
    if (tourFiles.has(f.id)) flags.push("Tour request");
    if (["buy", "rent"].includes(f.journey) && f.status === "active" && f.stage_index <= 2 && f.steps_done >= J.steps.length && !toured.has(f.id)) flags.push("Needs tour block");
    const rn = renewalBy.get(f.id);
    if (rn && ["active", "won"].includes(f.status)) { const d = Math.round((new Date(rn + "T12:00:00Z").getTime() - new Date(todayET + "T12:00:00Z").getTime()) / 86_400_000); if (d >= 0) flags.push(`Renewal in ${d}d`); }
    if (f.steps_done < J.steps.length) flags.push(`Profile ${Math.round((f.steps_done / J.steps.length) * 100)}%`);
    if (ago(f.updated_at) >= 7) flags.push(`Quiet ${ago(f.updated_at)}d`);
    const urgent = !assigned || flags.some((x) => x.startsWith("Client waiting")) || ago(f.updated_at) >= 7 || tourFiles.has(f.id);
    return {
      id: f.id, number: f.file_number, journey: f.journey, journeyLabel: journeyNames[f.journey] ?? J.label,
      name: `${owner?.first_name ?? ""} ${owner?.last_name ?? ""}`.trim() || owner?.email || "Client", title: fileTitle(f),
      createdAt: f.created_at, updatedAt: f.updated_at, stageIndex: Math.min(f.stage_index, J.stages.length - 1),
      stageName: J.stages[Math.min(f.stage_index, J.stages.length - 1)][0], stages: J.stages as [string, string][], status: f.status,
      email: owner?.email ?? null, phone: owner?.phone ?? null, sms: !!owner?.sms_consent,
      agent: pro ? `${pro.first_name} ${pro.last_name ?? ""}`.trim() : null, flags, urgent,
      loanOfficer: loA?.profiles ? `${loA.profiles.first_name} ${loA.profiles.last_name ?? ""}`.trim() : null, agentId: assigned?.professional_id ?? null, clientId: f.owner_id, clientFiles: perClient.get(f.owner_id) ?? 1, profilePct: Math.min(100, Math.round((f.steps_done / J.steps.length) * 100)),
      wakes: f.status === "dormant" && f.snoozed_until ? new Date(f.snoozed_until).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null,
      lostReason: f.status === "lost" ? f.lost_reason ?? null : null, _u: (!assigned ? 100 : 0) + (flags.some((x) => x.startsWith("Client waiting")) ? 50 : 0) + (tourFiles.has(f.id) ? 20 : 0),
    };
  });

  const now = Date.now();
  const within = (iso: string, from: number, to: number) => { const t = now - new Date(iso).getTime(); return t >= from * DAY && t < to * DAY; };
  const open = rows.filter((r) => r.status === "active");
  const firsts = (files ?? []).filter((f: any) => within(f.created_at, 0, 30)).map((f: any) => {
    const fp = byFile.get(f.id)?.firstPro; return fp ? (new Date(fp).getTime() - new Date(f.created_at).getTime()) / 3600_000 : null;
  }).filter((h: number | null): h is number => h !== null && h >= 0);
  const metrics: Metrics = {
    open: open.length,
    new30: rows.filter((r) => within(r.createdAt, 0, 30)).length,
    newPrev30: rows.filter((r) => within(r.createdAt, 30, 60)).length,
    attention: open.filter((r) => r.urgent).length,
    tourWaiting: open.filter((r) => r.flags.includes("Tour request")).length,
    won90: rows.filter((r) => r.status === "won" && within(r.updatedAt, 0, 90)).length,
    responseHours: firsts.length ? firsts.reduce((a: number, b: number) => a + b, 0) / firsts.length : null,
    byJourney: Object.keys(journeyNames).map((k) => ({ key: k, label: journeyNames[k], open: open.filter((r) => r.journey === k).length })),
    openRequests: openRequests ?? 0, newRequests: newRequests ?? 0,
  };
  rows.sort((a, b) => b._u - a._u || +new Date(b.updatedAt) - +new Date(a.updatedAt));

  return (
    <div className="stack bleed">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h1>Pipeline</h1>
        <span className="muted small">{me.first_name}, here is where everything stands.</span>
      </div>
      <PipelineBoard rows={rows} metrics={metrics} meId={me.id} canAssign={["staff", "admin"].includes(me.role)} />
    </div>
  );
}
