import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, JOURNEY_KEYS, fileTitle } from "@/lib/framework";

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

  return (
    <div className="stack">
      {list.length === 0 ? (
        <>
          <h1>Welcome{profile?.first_name ? `, ${profile.first_name}` : ""}. What can we help with?</h1>
          <p className="muted">
            Pick one. You can add more anytime, and each gets its own file with its own documents and updates.
          </p>
        </>
      ) : (
        <>
          <h1>Your files</h1>
          <p className="muted">Each one has its own stages, documents, and messages.</p>
        </>
      )}

      {list.map((f: any) => {
        const J = JOURNEYS[f.journey];
        const pct = Math.round((f.steps_done / J.steps.length) * 100);
        const stage = J.stages[Math.min(f.stage_index, J.stages.length - 1)][0];
        return (
          <Link key={f.id} className="filecard" href={`/file/${f.id}`}>
            <span>
              <span className="n">{f.file_number} · {J.label}</span>
              <b>{fileTitle(f)}</b>
              <span className="sub">{stage}{pct < 100 ? ` · profile ${pct}%` : ""}</span>
            </span>
            <span className="tag">{pct < 100 ? "Finish" : "Open"}</span>
          </Link>
        );
      })}

      <div className="card">
        <h2>{list.length ? "Start something new" : "Choose a journey"}</h2>
        <div className="stack" style={{ marginTop: 12 }}>
          {JOURNEY_KEYS.map((k) => (
            <Link key={k} className="filecard" href={`/start/${k}`}>
              <span><b>{JOURNEYS[k].label}</b><span className="sub">{JOURNEYS[k].sub}</span></span>
              <span className="tag">Start</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
