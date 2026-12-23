import { assignCoordinator } from "@/lib/coordinator";
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { isJourney, journey, FRAMEWORK_VERSION } from "@/lib/framework";

/** Creates the file after intake screen one. A half-finished profile is still a real record. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { journey: j, data, stepIndex } = await req.json();
  if (!isJourney(j)) return NextResponse.json({ error: "Unknown journey" }, { status: 400 });

  const { data: file, error } = await supabase
    .from("files")
    .insert({
      owner_id: user.id,
      journey: j,
      journey_version: FRAMEWORK_VERSION,   // this file renders under this version forever
      data: data ?? {},
      steps_done: (stepIndex ?? 0) + 1,
      stage_index: 1,
    })
    .select("id, file_number")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { data: profile } = await supabase
    .from("profiles").select("first_name, referred_by").eq("id", user.id).single();

  // Clients who came from an agent's page are assigned to that agent right away.
  let agentName = "";
  if (profile?.referred_by) {
    const db = supabaseAdmin();
    const { data: ag } = await db.from("profiles").select("id, first_name, last_name, role, active").eq("id", profile.referred_by).single();
    if (ag && ag.active !== false && ["agent", "loan_officer", "staff", "admin"].includes(ag.role)) {
      const { error: aerr } = await db.from("assignments").insert({
        file_id: file.id, professional_id: ag.id, role: ag.role === "loan_officer" ? "loan_officer" : "agent", is_primary: true,
      });
      if (!aerr) {
        agentName = [ag.first_name, ag.last_name].filter(Boolean).join(" ");
        await logEvent({ fileId: file.id, profileId: ag.id, actor: "system", type: "assignment.created", payload: { via: "agent_page" } });
      }
    }
  }

  await supabase.from("messages").insert({
    file_id: file.id,
    author_kind: "system",
    body: `Thanks ${profile?.first_name ?? "for reaching out"} — your file is open as ${file.file_number}. ` +
          (agentName ? `${agentName} is your agent and will be in touch shortly. ` : `An agent is being assigned now. `) +
          `Message us here anytime, day or night.`,
  });

  // Seed the journey's standing tasks from the framework.
  const tasks = journey(j).tasks.map((label) => ({ file_id: file.id, label }));
  if (tasks.length) await supabase.from("tasks").insert(tasks);

  await logEvent({ fileId: file.id, profileId: user.id, actor: "client", type: "file.opened",
    payload: { journey: j, file_number: file.file_number } });

  await assignCoordinator(file.id);
  await notify("file_opened", file.id);

  return NextResponse.json({ fileId: file.id, fileNumber: file.file_number });
}
