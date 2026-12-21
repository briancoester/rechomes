import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { journey } from "@/lib/framework";

/** Saves one intake screen onto an existing file. Steps never go backwards. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { fileId, data, stepIndex } = await req.json();

  const { data: current, error: readErr } = await supabase
    .from("files").select("id, journey, steps_done, owner_id").eq("id", fileId).single();
  if (readErr || !current) return NextResponse.json({ error: "File not found" }, { status: 404 });

  const byStaff = current.owner_id !== user.id;
  const stepsDone = Math.max(current.steps_done ?? 0, (stepIndex ?? 0) + 1);

  const { error } = await supabase
    .from("files").update({ data, steps_done: stepsDone }).eq("id", fileId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (stepsDone > (current.steps_done ?? 0)) {
    await logEvent({
      fileId, profileId: user.id, actor: byStaff ? "professional" : "client", type: "profile.step_completed",
      payload: { step: stepsDone, of: journey(current.journey).steps.length },
    });
  }
  const total = journey(current.journey).steps.length;
  if (stepsDone >= total && (current.steps_done ?? 0) < total) await notify("intake_complete", fileId);
  else if (stepsDone < total && !byStaff) {
    const J = journey(current.journey);
    await notify("file_updated", fileId, { step: J.steps[Math.min(stepIndex ?? 0, total - 1)].title, progress: `${stepsDone} of ${total} screens` });
  }
  return NextResponse.json({ fileId });
}
