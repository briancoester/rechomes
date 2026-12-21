import { isTourJourney, STAGE_LOOKING } from "@/lib/tourStages";
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { resumeByClient } from "@/lib/checkin";
import { blockText, isPart, tourDays, verifyTour } from "@/lib/tours";

/**
 * Client side of home tours: ask for blocks of time over the next 14 days, or cancel one.
 * Allowed with the signed link from the email (token) or a signed-in owner of the file.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  let fileId: string | null = null;
  if (b.token) fileId = verifyTour(String(b.token));
  else {
    const supabase = supabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (user && b.fileId) {
      const { data: f } = await supabase.from("files").select("id").eq("id", b.fileId).eq("owner_id", user.id).maybeSingle();
      fileId = f?.id ?? null;
    }
  }
  if (!fileId) return NextResponse.json({ error: "This link has expired. Sign in to schedule your tours." }, { status: 401 });

  const db = supabaseAdmin();
  const { data: file } = await db.from("files").select("id, owner_id, journey, status, stage_index").eq("id", fileId).single();
  if (!file || !isTourJourney(file.journey)) return NextResponse.json({ error: "File not found" }, { status: 404 });
  if (file.status === "lost" || file.status === "won") return NextResponse.json({ error: "This file is closed. Message us if plans change." }, { status: 409 });

  if (b.action === "cancel") {
    const { data: blk } = await db.from("tour_blocks").update({ status: "cancelled" })
      .eq("id", String(b.id ?? "")).eq("file_id", fileId).in("status", ["requested", "confirmed"]).select("id, day, part, status");
    if (!blk?.length) return NextResponse.json({ error: "That block is already closed." }, { status: 409 });
    const text = blockText(blk[0].day, blk[0].part);
    await db.from("messages").insert({ file_id: fileId, author_kind: "client", author_id: file.owner_id, body: `Cancelled tour block: ${text}.` });
    await logEvent({ fileId, profileId: file.owner_id, actor: "client", type: "tour.cancelled", payload: { id: blk[0].id } });
    await notify("client_message", fileId, { body: `Cancelled tour block: ${text}.` });
    return NextResponse.json({ ok: true });
  }

  // Ask for blocks.
  const allowed = new Set(tourDays());
  const asked: { day: string; part: any }[] = Array.isArray(b.blocks) ? b.blocks.slice(0, 30) : [];
  const clean = asked.filter((x) => allowed.has(String(x?.day)) && isPart(x?.part));
  if (!clean.length) return NextResponse.json({ error: "Pick at least one day and time within the next 14 days." }, { status: 400 });
  const note = String(b.note ?? "").trim().slice(0, 800);

  if (file.status === "dormant") await resumeByClient(fileId);
  const made: string[] = [];
  for (const x of clean) {
    const { error } = await db.from("tour_blocks").insert({ file_id: fileId, owner_id: file.owner_id, day: x.day, part: x.part, note: note || null });
    if (!error) made.push(blockText(x.day, x.part));
    else if (error.code !== "23505") return NextResponse.json({ error: "We couldn't save that. Please try again." }, { status: 400 });
  }
  if (!made.length) return NextResponse.json({ ok: true, already: true });
  await db.from("messages").insert({ file_id: fileId, author_kind: "client", author_id: file.owner_id, body: `Requested home tour blocks: ${made.join("; ")}.${note ? ` Note: ${note}` : ""}` });
  await logEvent({ fileId, profileId: file.owner_id, actor: "client", type: "tour.requested", payload: { blocks: made, note } });
  // Booking a block moves them on to "Looking at homes". Never backwards.
  if (file.stage_index < STAGE_LOOKING) {
    await db.from("files").update({ stage_index: STAGE_LOOKING }).eq("id", fileId).lt("stage_index", STAGE_LOOKING);
    await logEvent({ fileId, actor: "system", type: "file.stage_changed", payload: { from: file.stage_index, to: STAGE_LOOKING, reason: "tour scheduled" } });
  }
  await notify("tour_requested", fileId, { names: made, body: note });
  return NextResponse.json({ ok: true, count: made.length });
}
