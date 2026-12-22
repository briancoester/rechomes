import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { buildDrip } from "@/lib/drip";
import { DRIP } from "@/lib/dripContent";
import { sendEmail } from "@/lib/email";

/** Staff: send one of the series emails to yourself, to see it in a real inbox. Nothing goes to clients. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const db = supabaseAdmin();
  const { data: me } = await db.from("profiles").select("id, role, active, email, first_name, last_name, title, tagline, public_phone, public_email, photo_path, slug, public_profile").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin"].includes(me.role)) return NextResponse.json({ error: "Staff only" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const j = String(b.journey ?? ""), step = Number(b.step);
  if (!DRIP[j] || !Number.isInteger(step) || step < 0 || step >= DRIP[j].length) return NextResponse.json({ error: "Unknown email" }, { status: 400 });
  const mail = buildDrip({ journeyKey: j, step, fileId: "00000000-0000-0000-0000-000000000000", ownerId: me.id, first: me.first_name, voice: me as any, searchLink: "https://matrix.brightmls.com/Matrix/Public/Portal.aspx?ID=sample" });
  const r = await sendEmail({ to: me.email, subject: `[TEST] ${mail.subject}`, text: mail.text, html: mail.html, replyTo: mail.replyTo, headers: mail.headers });
  return NextResponse.json(r.sent ? { ok: true } : { error: "Email isn't set up here (no Resend key), so nothing was sent." }, { status: r.sent ? 200 : 502 });
}
