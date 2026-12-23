import { assignCoordinator } from "@/lib/coordinator";
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { sendEmail, inviteEmail } from "@/lib/email";
import { isJourney, journey, FRAMEWORK_VERSION } from "@/lib/framework";

/**
 * Staff sets a client up: creates (or finds) their profile, optionally opens a file with
 * whatever staff already knows, and emails a claim link. The client never fills in a form
 * to get started — they land in a file that is already theirs.
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: me } = await supabase
    .from("profiles").select("first_name, last_name, role, email").eq("id", user.id).single();
  if (!me || !["staff", "admin"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const body = await req.json();
  const email = String(body.email ?? "").trim().toLowerCase();
  const firstName = String(body.firstName ?? "").trim();
  const j: string | null = body.journey && isJourney(body.journey) ? body.journey : null;

  if (!firstName || !/^\S+@\S+\.\S+$/.test(email))
    return NextResponse.json({ error: "A first name and a valid email are required." }, { status: 400 });

  const admin = supabaseAdmin();

  // Does this person already have an account? Match on email, the same key Zoho dedupes on.
  const { data: existing } = await admin
    .from("profiles").select("id").ilike("email", email).maybeSingle();

  let clientId: string | null = existing?.id ?? null;

  if (!clientId) {
    // Create the auth user without a password. They sign in by link or Google later.
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { first_name: firstName, last_name: body.lastName ?? "", phone: body.phone ?? "" },
    });
    if (createErr || !created?.user)
      return NextResponse.json({ error: createErr?.message ?? "Could not create the account." }, { status: 400 });
    clientId = created.user.id;
    // The on_auth_user_created trigger wrote the profiles row; fill in what staff supplied.
    await admin.from("profiles")
      .update({ first_name: firstName, last_name: body.lastName ?? null, phone: body.phone ?? null })
      .eq("id", clientId);
  }

  // Open the file now if staff picked a journey, so the client has somewhere to land.
  let fileId: string | null = null;
  let fileNumber: string | null = null;
  if (j) {
    const prefill = body.prefill ?? {};
    const { data: file, error: fileErr } = await admin
      .from("files")
      .insert({
        owner_id: clientId, journey: j, journey_version: FRAMEWORK_VERSION,
        data: prefill, steps_done: 0, stage_index: 1,
      })
      .select("id, file_number").single();
    if (fileErr) return NextResponse.json({ error: fileErr.message }, { status: 400 });
    fileId = file.id; fileNumber = file.file_number;

    const tasks = journey(j).tasks.map((label) => ({ file_id: file.id, label }));
    if (tasks.length) await admin.from("tasks").insert(tasks);

    await admin.from("messages").insert({
      file_id: file.id, author_kind: "professional", author_id: user.id,
      body: `Hi ${firstName} — I set up your file as ${file.file_number}. Everything for this ` +
            `transaction will live here: documents, appointments, and messages. Reply any time.`,
    });

    await assignCoordinator(file.id, { note: "A team member invited this client and opened the file." });
    await logEvent({ fileId: file.id, profileId: clientId, actor: "professional",
      type: "file.opened", payload: { journey: j, by: "staff", file_number: file.file_number } });
  }

  const { data: invite, error: invErr } = await admin
    .from("invites")
    .insert({
      email, first_name: firstName, last_name: body.lastName ?? null, phone: body.phone ?? null,
      journey: j, prefill: body.prefill ?? {}, file_id: fileId,
      invited_by: user.id, note: body.note ?? null,
    })
    .select("token").single();
  if (invErr) return NextResponse.json({ error: invErr.message }, { status: 400 });

  const url = `${process.env.NEXT_PUBLIC_SITE_URL}/invite/${invite.token}`;
  const fromName = `${me.first_name} ${me.last_name ?? ""}`.trim();
  const mail = inviteEmail({ firstName, fromName, url, journey: j, note: body.note });
  const { sent } = await sendEmail({ to: email, ...mail, replyTo: me.email });

  await logEvent({ fileId, profileId: clientId, actor: "professional", type: "invite.sent",
    payload: { email, journey: j, emailed: sent } });

  return NextResponse.json({ ok: true, inviteUrl: url, fileId, fileNumber, emailed: sent });
}
