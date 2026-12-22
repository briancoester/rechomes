import AdminSearchLink from "@/components/AdminSearchLink";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";
import { displayPhone } from "@/lib/phone";
import AddFileForm from "@/components/AddFileForm";

export const dynamic = "force-dynamic";
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default async function ClientPage({ params }: { params: { id: string } }) {
  const me = await requireStaff();
  const supabase = supabaseServer();
  const [{ data: c }, { data: files }] = await Promise.all([
    supabase.from("profiles").select("id, first_name, last_name, email, phone, sms_consent, role").eq("id", params.id).maybeSingle(),
    supabase.from("files").select("id, file_number, journey, stage_index, steps_done, status, data, created_at, search_link, search_link_shared_at, assignments!left (released_at, profiles:professional_id (first_name, last_name))")
      .eq("owner_id", params.id).order("created_at", { ascending: false }),
  ]);
  if (!c || c.role !== "client") notFound();
  const name = `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.email;
  const back = encodeURIComponent(`/admin/client/${c.id}`);

  return (
    <div className="stack">
      <p style={{ margin: 0 }}><Link href="/admin">← Pipeline</Link></p>
      <div>
        <span className="n">Client profile</span>
        <h1 style={{ marginTop: 4 }}>{name}</h1>
        <p className="muted small" style={{ margin: 0 }}>
          {c.email}{c.phone ? ` · ${displayPhone(c.phone)}` : ""}{c.sms_consent ? " · texts OK" : " · no text consent"}
        </p>
        <div className="actions" style={{ flexWrap: "wrap", marginTop: 8 }}>
          {c.phone && <a className="btn ghost sm" href={`tel:+1${c.phone.replace(/\D/g, "").slice(-10)}`}>Call</a>}
          {c.email && <a className="btn ghost sm" href={`mailto:${c.email}`}>Email</a>}
        </div>
      </div>

      <h2 style={{ margin: "8px 0 0" }}>Files ({files?.length ?? 0})</h2>
      {(files ?? []).map((f: any) => {
        const J = JOURNEYS[f.journey]; const st = J.stages[Math.min(f.stage_index, J.stages.length - 1)][0];
        const asg = (f.assignments ?? []).find((a: any) => !a.released_at)?.profiles;
        const incomplete = f.steps_done < J.steps.length;
        return (
          <div key={f.id} className="card stack" style={{ padding: "14px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <span className="n">{f.file_number} · {J.label}</span>
                <b style={{ display: "block" }}>{fileTitle(f)}</b>
                <span className="muted small">{f.status === "active" ? `Stage: ${st}` : f.status === "dormant" ? "Snoozed" : f.status === "lost" ? "Lost" : "Won"} · Opened {fmt(f.created_at)} · {asg ? `${asg.first_name} ${asg.last_name ?? ""}` : "No agent assigned"}</span>
              </div>
              <div className="actions" style={{ flexWrap: "wrap" }}>
                <Link className="btn sm" href={`/admin/file/${f.id}`}>Open</Link>
                <Link className="btn ghost sm" href={`/start/${f.journey}?file=${f.id}&back=${back}`}>{incomplete ? `Fill out for ${c.first_name}` : "Edit her answers"}</Link>
              </div>
            </div>
            {["buy", "rent"].includes(f.journey) && f.status !== "lost" && (
              <details open={!!f.search_link} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>MLS search link{f.search_link ? " ✓" : ""}</summary>
                <div style={{ marginTop: 10 }}><AdminSearchLink fileId={f.id} link={f.search_link ?? null} sharedAt={f.search_link_shared_at ?? null} clientName={c.first_name || "the client"} rent={f.journey === "rent"} /></div>
              </details>
            )}
            {incomplete && <span className="muted small">Profile {Math.round((f.steps_done / J.steps.length) * 100)}% complete</span>}
          </div>
        );
      })}
      <AddFileForm clientId={c.id} firstName={c.first_name || "this client"} canAssign={["staff", "admin"].includes(me.role)} />
    </div>
  );
}
