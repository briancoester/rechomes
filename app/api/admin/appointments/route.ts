import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { sendEmail, appointmentEmail } from "@/lib/email";

/** Staff schedules an appointment; the client sees it in their file and gets an email. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { fileId, title, kind, startsAt, endsAt, location, details, notify } = await req.json();
  if (!title?.trim() || !startsAt)
    return NextResponse.json({ error: "A title and a start time are required." }, { status: 400 });

  const { data: appt, error } = await supabase
    .from("appointments")
    .insert({
      file_id: fileId, title, kind: kind || "consultation",
      starts_at: new Date(startsAt).toISOString(),
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      location: location || null, details: details || null, created_by: user.id,
    })
    .select("id, starts_at").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });

  const admin = supabaseAdmin();
  const when = new Date(appt.starts_at).toLocaleString("en-US", {
    weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/New_York",
  });

  // Put it in the thread too, so the client sees it wherever they look.
  await admin.from("messages").insert({
    file_id: fileId, author_kind: "professional", author_id: user.id,
    body: `Scheduled: ${title} — ${when}${location ? ` at ${location}` : ""}.` +
          `${details ? ` ${details}` : ""} You can confirm it in your file.`,
  });

  if (notify !== false) {
    const { data: file } = await admin
      .from("files").select("owner_id, profiles:owner_id (first_name, email)").eq("id", fileId).single();
    const owner: any = file?.profiles;
    if (owner?.email) {
      const mail = appointmentEmail({
        firstName: owner.first_name, title, when, location, details,
        url: `${process.env.NEXT_PUBLIC_SITE_URL}/file/${fileId}`,
      });
      await sendEmail({ to: owner.email, ...mail });
    }
  }

  await logEvent({ fileId, profileId: user.id, actor: "professional", type: "appointment.scheduled",
    payload: { title, kind, starts_at: appt.starts_at } });

  return NextResponse.json({ ok: true, id: appt.id });
}

/** Cancel or complete an appointment. */
export async function PATCH(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { id, status } = await req.json();
  if (!["scheduled", "confirmed", "completed", "cancelled"].includes(status))
    return NextResponse.json({ error: "Bad status" }, { status: 400 });

  const { data, error } = await supabase
    .from("appointments").update({ status }).eq("id", id).select("file_id, title").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });

  await logEvent({ fileId: data.file_id, profileId: user.id, actor: "professional",
    type: "appointment.updated", payload: { status, title: data.title } });
  return NextResponse.json({ ok: true });
}
