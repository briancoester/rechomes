import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { journey } from "@/lib/framework";

/**
 * Staff actions on a file: move the stage, message the client as yourself, assign a
 * professional, publish a report. One route so every change writes its own event.
 */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!me || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const { fileId, action, payload } = await req.json();
  const admin = supabaseAdmin();

  if (action === "stage") {
    const { data: file } = await supabase
      .from("files").select("journey, stage_index").eq("id", fileId).single();
    if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });

    const J = journey(file.journey);
    const next = Math.max(0, Math.min(Number(payload.stageIndex), J.stages.length - 1));

    const { error } = await supabase.from("files").update({ stage_index: next }).eq("id", fileId);
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });

    if (next !== file.stage_index) {
      await admin.from("messages").insert({
        file_id: fileId, author_kind: "professional", author_id: user.id,
        body: `You're now at: ${J.stages[next][0]}. ${J.stages[next][1]}.`,
      });
      await logEvent({ fileId, profileId: user.id, actor: "professional", type: "stage.changed",
        payload: { from: file.stage_index, to: next, stage: J.stages[next][0] } });
      await notify("stage_changed", fileId, { stage: J.stages[next][0] });
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "message") {
    if (!payload.body?.trim()) return NextResponse.json({ error: "Empty message" }, { status: 400 });
    const { error } = await supabase.from("messages").insert({
      file_id: fileId, author_id: user.id, author_kind: "professional", body: payload.body,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: "message.sent" });
    await notify("team_message", fileId, { body: payload.body });
    return NextResponse.json({ ok: true });
  }

  if (action === "assign") {
    if (!["staff", "admin"].includes(me.role))
      return NextResponse.json({ error: "Only the office can assign files" }, { status: 403 });

    await admin.from("assignments")
      .update({ released_at: new Date().toISOString() })
      .eq("file_id", fileId).eq("role", payload.role).is("released_at", null);

    const { error } = await admin.from("assignments").insert({
      file_id: fileId, professional_id: payload.professionalId,
      role: payload.role ?? "agent", is_primary: true,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const { data: pro } = await admin
      .from("profiles").select("first_name, last_name, phone, email")
      .eq("id", payload.professionalId).single();

    await admin.from("messages").insert({
      file_id: fileId, author_kind: "professional", author_id: user.id,
      body: `${pro?.first_name} ${pro?.last_name ?? ""} is now your ` +
            `${payload.role === "loan_officer" ? "loan officer" : "agent"}. ` +
            `${pro?.phone ? `Reach them at ${pro.phone}` : ""}${pro?.email ? ` or ${pro.email}` : ""}.`,
    });
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: "assignment.created",
      payload: { role: payload.role, professional: `${pro?.first_name} ${pro?.last_name ?? ""}`.trim() } });
    return NextResponse.json({ ok: true });
  }

  if (action === "report") {
    // A licensed human owns the numbers. prepared_by is who signs off.
    const { error } = await supabase.from("reports").insert({
      file_id: fileId, kind: payload.kind ?? "cma",
      low_value: payload.low ? Number(String(payload.low).replace(/[^0-9.]/g, "")) : null,
      high_value: payload.high ? Number(String(payload.high).replace(/[^0-9.]/g, "")) : null,
      narrative: payload.narrative ?? null,
      prepared_by: user.id,
      delivered_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });

    const { data: file } = await supabase.from("files").select("journey, stage_index").eq("id", fileId).single();
    if (file && file.stage_index < 2) await supabase.from("files").update({ stage_index: 2 }).eq("id", fileId);

    await admin.from("messages").insert({
      file_id: fileId, author_kind: "professional", author_id: user.id,
      body: `Your ${payload.kind === "rent_analysis" ? "rent analysis" : "value report"} is ready — ` +
            `it's at the top of your file now. Let me know what questions come up.`,
    });
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: "report.delivered",
      payload: { kind: payload.kind } });
    return NextResponse.json({ ok: true });
  }

  if (action === "task") {
    if (!payload.label?.trim()) return NextResponse.json({ error: "Empty task" }, { status: 400 });
    const { error } = await supabase.from("tasks").insert({
      file_id: fileId, label: payload.label,
      owner_kind: payload.ownerKind ?? "client",
      due_at: payload.dueAt ? new Date(payload.dueAt).toISOString() : null,
      created_by: "human",
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: "task.created" });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
