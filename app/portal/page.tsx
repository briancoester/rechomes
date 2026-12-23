import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";
import { GOAL_ORDER, GOAL_TEXT, GoalIcon } from "@/lib/icons";
import ServiceRequests from "@/components/ServiceRequests";
import type { Req } from "@/lib/services";
import QuickMessage from "@/components/QuickMessage";
import StageTracker from "@/components/StageTracker";
import { nextStepFor } from "@/lib/nextStep";
import { signTour } from "@/lib/tourToken";
import { isTourJourney, LAST_BUTTON_STAGE } from "@/lib/tourStages";
import { sheetKindFor, SHEET_CREATE } from "@/lib/calc/kinds";

export const dynamic = "force-dynamic";

export default async function Portal() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: profile } = await supabase
    .from("profiles").select("first_name").eq("id", user.id).single();

  // RLS limits this to files the user owns, collaborates on, or is assigned to.
  const { data: files } = await supabase
    .from("files")
    .select("id, file_number, journey, stage_index, steps_done, status, snoozed_until, created_at, data")
    .order("created_at", { ascending: false });

  const list = files ?? [];
  const ids = list.map((f: any) => f.id);
  const none = { data: [] as any[] };
  const [{ data: openTasks }, { data: docRows }, { data: reportRows }, { data: blockRows }, { data: pros }] = ids.length
    ? await Promise.all([
        supabase.from("tasks").select("file_id, label").in("file_id", ids).is("completed_at", null).order("created_at"),
        supabase.from("documents").select("file_id").in("file_id", ids).is("deleted_at", null),
        supabase.from("reports").select("file_id").in("file_id", ids).not("delivered_at", "is", null),
        supabase.from("tour_blocks").select("file_id, day, part, status").in("file_id", ids).in("status", ["requested", "confirmed"]).order("day"),
        supabase.from("assignments").select("file_id, role, profiles:professional_id (first_name)").in("file_id", ids).is("released_at", null).eq("is_primary", true),
      ])
    : [none, none, none, none, none];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const { data: reqs } = await supabase.from("service_requests")
    .select("id, service, note, status, quote_amount, quote_note, created_at, file_id")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).limit(30);

  return (
    <div className="stack">
      {list.length === 0 ? (
        <>
          <h1>Welcome{profile?.first_name && profile.first_name !== "Friend" ? `, ${profile.first_name}` : ""}.</h1>
          <p className="lead">
            Pick a goal below. You can add more anytime, and each gets its own file with its own documents and updates.
          </p>
        </>
      ) : (
        <>
          <h1>{profile?.first_name && profile.first_name !== "Friend" ? `Welcome, ${profile.first_name}` : "Your files"}</h1>
          <p className="lead">Everything you've started with REC, in one place. Each file has its own stages, documents and messages.</p>
        </>
      )}

      {list.map((f: any) => {
        const J = JOURNEYS[f.journey];
        const stageIdx = Math.min(f.stage_index, J.stages.length - 1);
        const tourable = isTourJourney(f.journey) && f.status !== "lost" && f.status !== "won" && f.stage_index <= LAST_BUTTON_STAGE;
        const upcoming = (blockRows ?? []).filter((t: any) => t.file_id === f.id && t.day >= today)[0] ?? null;
        const tourUrl = `/tours/${signTour(f.id)}?back=${encodeURIComponent("/portal")}`;
        const ns = nextStepFor({
          fileId: f.id, journey: f.journey, status: f.status, snoozedUntil: f.snoozed_until, stageIndex: f.stage_index,
          stepsLeft: Math.max(0, J.steps.length - f.steps_done), tourable, tourUrl, upcomingBlock: upcoming,
          hasReport: (reportRows ?? []).some((r: any) => r.file_id === f.id),
          docCount: (docRows ?? []).filter((r: any) => r.file_id === f.id).length,
          openTask: (openTasks ?? []).find((t: any) => t.file_id === f.id)?.label ?? null,
        });
        const mine = (pros ?? []).filter((p: any) => p.file_id === f.id);
        const who = (mine.find((p: any) => p.role === "agent") ?? mine.find((p: any) => !["loan_officer", "staff"].includes(p.role)) ?? mine[0])?.profiles?.first_name;
        const opened = new Date(f.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
        return (
          <div key={f.id} className="filecard" data-j={f.journey} style={{ display: "block" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <Link href={`/file/${f.id}`} style={{ color: "inherit", textDecoration: "none", flex: 1 }}>
                <span className="n">{f.file_number} · {J.label}</span>
                <b>{fileTitle(f)}</b>
                <span className="sub">Opened {opened}</span>
              </Link>
              <Link className="tag" href={`/file/${f.id}`}>Open</Link>
            </div>
            <div style={{ marginTop: 10 }}><StageTracker variant="compact" stages={J.stages as [string, string][]} index={stageIdx} lost={f.status === "lost"} /></div>
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
              <span className="status">Your next step</span>
              <p style={{ margin: "6px 0 0" }}>{ns.text}</p>
              <div className="actions" style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                {ns.href && ns.label && <Link className="btn sm" href={ns.href}>{ns.label}</Link>}
                {tourable && ns.href !== tourUrl && <Link className="btn ghost sm" href={tourUrl}>Schedule a tour block</Link>}
                {sheetKindFor(f.journey) && f.status !== "lost" && <Link className="btn ghost sm" href={`/sheet/${f.id}/${sheetKindFor(f.journey)}`}>{SHEET_CREATE[sheetKindFor(f.journey)!]}</Link>}
                <QuickMessage fileId={f.id} who={who && who !== "Friend" ? who : "your agent"} />
              </div>
            </div>
          </div>
        );
      })}

      <p className="q" id="qNew">{list.length ? "Start another file" : "Choose a goal"}</p>
      <div className="tiles" role="group" aria-labelledby="qNew">
        {GOAL_ORDER.map((k) => (
          <Link key={k} className={"tile" + (GOAL_TEXT[k].accent ? " acc" : "")} href={`/start/${k}`}>
            <GoalIcon k={k} />
            <b>{GOAL_TEXT[k].label}</b>
            <span>{list.some((f: any) => f.journey === k) ? "Start another" : GOAL_TEXT[k].desc}</span>
          </Link>
        ))}
      </div>
      <div className="card">
        <ServiceRequests files={list.map((f: any) => ({ id: f.id, label: `${fileTitle(f)} (${f.file_number})` }))} requests={(reqs ?? []) as Req[]} />
      </div>

      <p className="fine">
        Questions? Call <a href="tel:8886948494">888-694-8494</a> or email <a href="mailto:solutions@rec.homes">solutions@rec.homes</a>.
      </p>
    </div>
  );
}
