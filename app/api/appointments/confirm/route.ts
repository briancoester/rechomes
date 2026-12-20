import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

/** The client confirms an appointment from their own file. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { id } = await req.json();

  // RLS on select proves this user is on the file before we write as the service role.
  const { data: appt } = await supabase
    .from("appointments").select("id, file_id, title").eq("id", id).maybeSingle();
  if (!appt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await supabaseAdmin().from("appointments")
    .update({ status: "confirmed", client_confirmed_at: new Date().toISOString() })
    .eq("id", id);

  await logEvent({ fileId: appt.file_id, profileId: user.id, actor: "client",
    type: "appointment.confirmed", payload: { title: appt.title } });
  await notify("appointment_confirmed", appt.file_id, { title: appt.title });
  return NextResponse.json({ ok: true });
}
