import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { sendEmail, staffInviteEmail } from "@/lib/email";

/** Office staff and admins add a loan officer. Assigning them to a file is the existing "assign" action. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("id, first_name, last_name, role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin"].includes(me.role))
    return NextResponse.json({ error: "Only the office can add loan officers." }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const firstName = String(b.firstName ?? "").trim();
  const lastName = String(b.lastName ?? "").trim();
  const company = String(b.company ?? "").trim() || null;
  const nmls = String(b.nmls ?? "").trim() || null;
  const phone = String(b.phone ?? "").replace(/\D/g, "").slice(-10) || null;
  if (!firstName || !/^\S+@\S+\.\S+$/.test(email))
    return NextResponse.json({ error: "A first name and a valid email are required." }, { status: 400 });

  const db = supabaseAdmin();
  const { data: existing } = await db.from("profiles").select("id, role").ilike("email", email).maybeSingle();
  if (existing && existing.role === "client")
    return NextResponse.json({ error: "That email already belongs to a client. Use a different email for the loan officer." }, { status: 409 });
  if (existing && existing.role !== "loan_officer")
    return NextResponse.json({ error: "That email is already on the team with another role." }, { status: 409 });

  let id = existing?.id as string | undefined;
  if (!id) {
    const { data: created, error } = await db.auth.admin.createUser({
      email, email_confirm: true, user_metadata: { first_name: firstName, last_name: lastName },
    });
    if (error || !created?.user) return NextResponse.json({ error: error?.message ?? "Could not create the account." }, { status: 400 });
    id = created.user.id;
  }
  const { error: upErr } = await db.from("profiles").update({
    first_name: firstName, last_name: lastName || null, role: "loan_officer", company, license_number: nmls,
    title: "Loan officer", active: true, invited_by: me.id, ...(phone ? { phone } : {}),
  }).eq("id", id);
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

  let emailed = false;
  if (!existing) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
    const msg = staffInviteEmail({ firstName, fromName: [me.first_name, me.last_name].filter(Boolean).join(" ") || "Your admin", role: "Loan officer", url: `${site}/staff` });
    emailed = (await sendEmail({ to: email, subject: msg.subject, text: msg.text })).sent;
  }
  await logEvent({ profileId: me.id, actor: "professional", type: existing ? "team.role_set" : "team.invited", payload: { member: id, email, role: "loan_officer" } });
  return NextResponse.json({ ok: true, id, emailed });
}
