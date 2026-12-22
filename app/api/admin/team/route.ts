import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { sendEmail, staffInviteEmail } from "@/lib/email";

const ROLES = ["admin", "staff", "agent", "loan_officer"];
const LABEL: Record<string, string> = {
  admin: "Admin", staff: "Office staff", agent: "Agent", loan_officer: "Loan officer",
};
const OWNER = (process.env.OWNER_EMAIL || "brian@rec.homes").toLowerCase();

/** Only an active admin may touch the team. Checked here and again by the database. */
async function admin() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  const { data: me } = await supabase
    .from("profiles").select("id, first_name, last_name, role, active, email").eq("id", user.id).single();
  if (!me || me.role !== "admin" || me.active === false)
    return { error: NextResponse.json({ error: "Admins only" }, { status: 403 }) };
  return { me };
}

/** Invite a new team member: creates their account, sets role and details, optionally emails them. */
export async function POST(req: Request) {
  const a = await admin();
  if (a.error) return a.error;
  const me = a.me!;

  const body = await req.json();
  const email = String(body.email ?? "").trim().toLowerCase();
  const firstName = String(body.firstName ?? "").trim();
  const lastName = String(body.lastName ?? "").trim();
  const role = String(body.role ?? "");
  const title = String(body.title ?? "").trim() || null;
  const license = String(body.license ?? "").trim() || null;
  const company = String(body.company ?? "").trim() || null;
  const phone = String(body.phone ?? "").replace(/\D/g, "").slice(-10) || null;

  if (!firstName || !/^\S+@\S+\.\S+$/.test(email))
    return NextResponse.json({ error: "A first name and a valid email are required." }, { status: 400 });
  if (!ROLES.includes(role))
    return NextResponse.json({ error: "Pick a role." }, { status: 400 });

  const db = supabaseAdmin();
  const { data: existing } = await db.from("profiles").select("id, role").ilike("email", email).maybeSingle();

  let id = existing?.id as string | undefined;
  if (!id) {
    const { data: created, error } = await db.auth.admin.createUser({
      email, email_confirm: true,
      user_metadata: { first_name: firstName, last_name: lastName },
    });
    if (error || !created?.user)
      return NextResponse.json({ error: error?.message ?? "Could not create the account." }, { status: 400 });
    id = created.user.id;
  }

  // The service role may set role; the database's privilege guard lets it through.
  const { error: upErr } = await db.from("profiles").update({
    first_name: firstName, last_name: lastName || null, role, title, license_number: license, company, ...(phone ? { phone } : {}),
    active: true, invited_by: me.id,
  }).eq("id", id);
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

  const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
  const url = `${site}/staff`;

  let emailed = false;
  if (body.sendEmail !== false) {
    const msg = staffInviteEmail({
      firstName, fromName: [me.first_name, me.last_name].filter(Boolean).join(" ") || "Your admin",
      role: LABEL[role], url,
    });
    emailed = (await sendEmail({ to: email, subject: msg.subject, text: msg.text })).sent;
  }

  await logEvent({ profileId: me.id, actor: "professional", type: existing ? "team.role_set" : "team.invited",
    payload: { member: id, email, role } });

  return NextResponse.json({ ok: true, id, url, emailed });
}

/** Change a team member's role, details, or access. */
export async function PATCH(req: Request) {
  const a = await admin();
  if (a.error) return a.error;
  const me = a.me!;

  const body = await req.json();
  const id = String(body.id ?? "");
  const db = supabaseAdmin();
  const { data: target } = await db.from("profiles").select("id, email, role, active").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Person not found." }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (body.role !== undefined) {
    if (![...ROLES, "client"].includes(body.role)) return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    patch.role = body.role;
  }
  if (body.firstName !== undefined) {
    const fn = String(body.firstName).trim().slice(0, 60);
    if (!fn) return NextResponse.json({ error: "Add a first name." }, { status: 400 });
    patch.first_name = fn; patch.last_name = String(body.lastName ?? "").trim().slice(0, 60) || null;
  }
  if (body.company !== undefined) patch.company = String(body.company).trim().slice(0, 120) || null;
  if (body.active !== undefined) patch.active = !!body.active;
  if (body.title !== undefined) patch.title = String(body.title).trim() || null;
  if (body.license !== undefined) patch.license_number = String(body.license).trim() || null;

  // Guard rails: the owner can never be demoted or switched off, and you cannot lock yourself out.
  const losesAdmin = (patch.role !== undefined && patch.role !== "admin") || patch.active === false;
  if (losesAdmin && target.email.toLowerCase() === OWNER)
    return NextResponse.json({ error: "The owner account can't be demoted or deactivated." }, { status: 400 });
  if (losesAdmin && target.id === me.id)
    return NextResponse.json({ error: "You can't remove your own admin access." }, { status: 400 });

  const { error } = await db.from("profiles").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logEvent({ profileId: me.id, actor: "professional", type: "team.updated", payload: { member: id, ...patch } });
  return NextResponse.json({ ok: true });
}
