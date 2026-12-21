import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { blockText, isPart, tourDays } from "@/lib/tours";
import { isTourJourney, STAGE_LOOKING } from "@/lib/tourStages";

/** Staff side: confirm a tour block, or say it will not work. Who may see the block is decided by RLS on the read. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const db = supabaseAdmin();

  // Staff set up a block for a client who gave their availability by phone, text or in person.
  if (b.action === "schedule") {
    const { data: file } = await supabase.from("files").select("id, owner_id, journey, status, stage_index").eq("id", String(b.fileId ?? "")).maybeSingle();   // RLS: only files this person can see
    if (!file || !isTourJourney(file.journey)) return NextResponse.json({ error: "Tours are for buy and rent files." }, { status: 404 });
    if (file.status === "lost" || file.status === "won") return NextResponse.json({ error: "This file is closed." }, { status: 409 });
    const allowed = new Set(tourDays());
    const clean = (Array.isArray(b.blocks) ? b.blocks.slice(0, 30) : []).filter((x: any) => allowed.has(String(x?.day)) && isPart(x?.part));
    if (!clean.length) return NextResponse.json({ error: "Pick at least one day and time within the next 14 days." }, { status: 400 });
    const note = String(b.note ?? "").trim().slice(0, 800);
    const made: string[] = [];
    for (const x of clean) {
      const { error } = await db.from("tour_blocks").insert({ file_id: file.id, owner_id: file.owner_id, day: x.day, part: x.part, note: note || null,
        status: "confirmed", confirmed_by: user.id, confirmed_at: new Date().toISOString() });
      if (!error) made.push(blockText(x.day, x.part));
      else if (error.code !== "23505") return NextResponse.json({ error: "Couldn't save that block. Try again." }, { status: 400 });
    }
    if (!made.length) return NextResponse.json({ ok: true, already: true });
    if (file.stage_index < STAGE_LOOKING) await db.from("files").update({ stage_index: STAGE_LOOKING }).eq("id", file.id);
    await db.from("messages").insert({ file_id: file.id, author_kind: "professional", author_id: user.id, body: `I scheduled your home tour ${made.length > 1 ? "blocks" : "block"}: ${made.join("; ")}. I'll reach out to set the actual tour times.` });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "tour.scheduled_by_staff", payload: { blocks: made, note } });
    if (b.emailClient !== false) await notify("tour_update", file.id, { stage: "confirmed", names: made });
    return NextResponse.json({ ok: true, made: made.length });
  }

  const { data: t } = await supabase.from("tour_blocks").select("id, file_id, owner_id, day, part, status").eq("id", String(b.id ?? "")).maybeSingle();
  if (!t) return NextResponse.json({ error: "Block not found" }, { status: 404 });
  if (!["confirm", "decline"].includes(b.action)) return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  if (!["requested", "confirmed"].includes(t.status)) return NextResponse.json({ error: "That block is already closed." }, { status: 409 });

  const ok = b.action === "confirm";
  await db.from("tour_blocks").update({ status: ok ? "confirmed" : "declined", confirmed_by: user.id, confirmed_at: new Date().toISOString() }).eq("id", t.id);
  const text = blockText(t.day, t.part);
  await db.from("messages").insert({ file_id: t.file_id, author_kind: "system", body: ok ? `Your home tour block is confirmed: ${text}.` : `We couldn't make this tour block work: ${text}. Please pick another.` });
  await logEvent({ fileId: t.file_id, profileId: user.id, actor: "professional", type: ok ? "tour.confirmed" : "tour.declined", payload: { id: t.id } });
  await notify("tour_update", t.file_id, { stage: ok ? "confirmed" : "declined", names: [text] });
  return NextResponse.json({ ok: true });
}
