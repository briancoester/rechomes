import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, fileTitle } from "@/lib/framework";
import { GOAL_ORDER, GOAL_TEXT, GoalIcon } from "@/lib/icons";
import ServiceRequests from "@/components/ServiceRequests";
import type { Req } from "@/lib/services";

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
    .select("id, file_number, journey, stage_index, steps_done, data")
    .order("created_at", { ascending: false });

  const list = files ?? [];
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
        const pct = Math.round((f.steps_done / J.steps.length) * 100);
        const stage = J.stages[Math.min(f.stage_index, J.stages.length - 1)][0];
        return (
          <Link key={f.id} className="filecard" data-j={f.journey} href={`/file/${f.id}`}>
            <span>
              <span className="n">{f.file_number} · {J.label}</span>
              <b>{fileTitle(f)}</b>
              <span className="sub">{stage}{pct < 100 ? ` · profile ${pct}%` : ""}</span>
            </span>
            <span className="tag">{pct < 100 ? "Finish" : "Open"}</span>
          </Link>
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
