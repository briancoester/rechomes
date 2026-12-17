import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const ago = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY);

export default async function AdminHome() {
  const me = await requireStaff();
  const supabase = supabaseServer();

  // RLS does the scoping: office sees everything, an agent sees only assigned files.
  const { data: files } = await supabase
    .from("files")
    .select(`id, file_number, journey, stage_index, steps_done, status, data, created_at, updated_at,
             profiles:owner_id (first_name, last_name, email, phone),
             assignments!left (role, released_at, profiles:professional_id (first_name, last_name)),
             messages (author_kind, created_at),
             appointments (title, starts_at, status)`)
    .neq("status", "lost")
    .order("updated_at", { ascending: false })
    .limit(100);

  const list = files ?? [];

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
        <Link className="btn sm" href="/admin/new">Set up a client</Link>
      </div>
      <p className="muted small">
        {me.first_name}, you have {rows.length} active file{rows.length === 1 ? "" : "s"}
        {needsAttention.length ? ` · ${needsAttention.length} need attention` : " · all current"}.
      </p>

      {rows.length === 0 && (
        <div className="card">
          <h2>No files yet</h2>
          <p className="muted">Set up your first client and we&apos;ll email them a link to their portal.</p>
          <Link className="btn" href="/admin/new" style={{ marginTop: 12 }}>Set up a client</Link>
        </div>
      )}

      {rows.map(({ f, J, assigned, upcoming, flags }) => {
        const owner: any = f.profiles;
        const pro: any = assigned?.profiles;
        return (
          <Link key={f.id} className="filecard" href={`/admin/file/${f.id}`}>
            <span>
              <span className="n">{f.file_number} · {J.label}</span>
              <b>{owner?.first_name} {owner?.last_name ?? ""}</b>
              <span className="sub">
                {fileTitle(f)} · {J.stages[Math.min(f.stage_index, J.stages.length - 1)][0]}
              </span>
              <span className="sub">
                {pro ? `${pro.first_name} ${pro.last_name ?? ""}` : "No agent assigned"}
                {upcoming ? ` · ${upcoming.title} ${new Date(upcoming.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}
              </span>
              {flags.length > 0 && (
                <span className="chips" style={{ marginTop: 6 }}>
                  {flags.map((x) => (
                    <span key={x} className="tag"
                      style={x.startsWith("Client waiting") || x === "Unassigned"
                        ? { color: "var(--warn)", borderColor: "var(--warn)" } : undefined}>
                      {x}
                    </span>
                  ))}
                </span>
              )}
            </span>
            <span className="tag">Open</span>
          </Link>
        );
      })}
    </div>
  );
}
