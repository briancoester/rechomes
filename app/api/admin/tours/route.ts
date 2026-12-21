import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { blockText } from "@/lib/tourText";

/** Staff side: confirm a tour block, or say it will not work. Who may see the block is decided by RLS on the read. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const { data: t } = await supabase.from("tour_blocks").select("id, file_id, owner_id, day, part, status").eq("id", String(b.id ?? "")).maybeSingle();
  if (!t) return NextResponse.json({ error: "Block not found" }, { status: 404 });
  if (!["confirm", "decline"].includes(b.action)) return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  if (!["requested", "confirmed"].includes(t.status)) return NextResponse.json({ error: "That block is already closed." }, { status: 409 });

  const ok = b.action === "confirm";
  const db = supabaseAdmin();
  await db.from("tour_blocks").update({ status: ok ? "confirmed" : "declined", confirmed_by: user.id, confirmed_at: new Date().toISOString() }).eq("id", t.id);
  const text = blockText(t.day, t.part);
  await db.from("messages").insert({ file_id: t.file_id, author_kind: "system", body: ok ? `Your home tour block is confirmed: ${text}.` : `We couldn't make this tour block work: ${text}. Please pick another.` });
  await logEvent({ fileId: t.file_id, profileId: user.id, actor: "professional", type: ok ? "tour.confirmed" : "tour.declined", payload: { id: t.id } });
  await notify("tour_update", t.file_id, { stage: ok ? "confirmed" : "declined", names: [text] });
  return NextResponse.json({ ok: true });
}
