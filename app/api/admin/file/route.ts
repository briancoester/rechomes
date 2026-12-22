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

  const name = async () => {
    const { data: p } = await supabase.from("profiles").select("first_name, last_name").eq("id", user.id).single();
    return [p?.first_name, p?.last_name].filter(Boolean).join(" ") || "Team";
  };
  // These actions all start from a file this person is allowed to see (RLS decides).
  if (["lost", "snooze", "reopen", "delete"].includes(action)) {
    const { data: file } = await supabase.from("files").select("id, file_number, status").eq("id", fileId).single();
    if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
    const by = await name();

    if (action === "lost") {
      const reason = String(payload?.reason ?? "").trim().slice(0, 500);
      const { error } = await admin.from("files").update({
        status: "lost", lost_at: new Date().toISOString(), lost_reason: reason || null, snoozed_until: null,
      }).eq("id", fileId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.lost", payload: { reason } });
      await notify("file_lost", fileId, { body: reason, by });
      return NextResponse.json({ ok: true });
    }

    if (action === "snooze") {
      const until = new Date(Date.now() + 90 * 86_400_000);
      const { error } = await admin.from("files").update({
        status: "dormant", snoozed_at: new Date().toISOString(), snoozed_until: until.toISOString(), reengaged_at: null,
      }).eq("id", fileId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.snoozed", payload: { until: until.toISOString() } });
      await notify("file_snoozed", fileId, { by, title: until.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) });
      return NextResponse.json({ ok: true });
    }

    if (action === "reopen") {
      const { error } = await admin.from("files").update({
        status: "active", snoozed_until: null, lost_at: null, lost_reason: null,
        next_checkin_at: new Date(Date.now() + 90 * 86_400_000).toISOString(),
      }).eq("id", fileId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.reopened" });
      return NextResponse.json({ ok: true });
    }

    // delete: office only, and the file number must be typed back
    if (!["staff", "admin"].includes(me.role))
      return NextResponse.json({ error: "Only office staff can delete a file." }, { status: 403 });
    if (String(payload?.confirm ?? "").trim().toUpperCase() !== String(file.file_number).toUpperCase())
      return NextResponse.json({ error: "Type the file number exactly to confirm." }, { status: 400 });
    const { data: docs } = await admin.from("documents").select("storage_path").eq("file_id", fileId);
    const paths = (docs ?? []).map((d: any) => d.storage_path).filter(Boolean);
    if (paths.length) await admin.storage.from("documents").remove(paths);
    // Logged first: events keep their row (file link is cleared) so the audit trail survives.
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.deleted",
      payload: { file_number: file.file_number, documents_removed: paths.length } });
    const { error } = await admin.from("files").delete().eq("id", fileId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, deleted: true });
  }

  if (action === "stage") {
    const { data: file } = await supabase
      .from("files").select("journey, stage_index, status").eq("id", fileId).single();
    if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });

    const J = journey(file.journey);
    const next = Math.max(0, Math.min(Number(payload.stageIndex), J.stages.length - 1));

    const { error } = await supabase.from("files").update({ stage_index: next }).eq("id", fileId);
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });

    // A rental that is occupied is done: it counts as a closed (won) file. Moving it back reopens it.
    if (file.journey === "listing" && !["lost"].includes(file.status)) {
      const last = J.stages.length - 1;
      if (next === last && file.status !== "won") {
        await admin.from("files").update({ status: "won", snoozed_until: null, next_checkin_at: null }).eq("id", fileId);
        await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.closed", payload: { reason: "occupied" } });
      } else if (next < last && file.status === "won") {
        await admin.from("files").update({ status: "active", next_checkin_at: new Date(Date.now() + 90 * 86_400_000).toISOString() }).eq("id", fileId);
        await logEvent({ fileId, profileId: user.id, actor: "professional", type: "file.reopened" });
      }
    }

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
    await notify("team_message", fileId, { body: payload.body, author: await name() });
    return NextResponse.json({ ok: true });
  }

  if (action === "assign" || action === "unassign") {
    if (!["staff", "admin"].includes(me.role))
      return NextResponse.json({ error: "Only the office can change who is on a file" }, { status: 403 });
    const role = String(payload?.role ?? "agent");
    if (!["agent", "loan_officer", "staff", "title", "inspector", "other"].includes(role))
      return NextResponse.json({ error: "Unknown role" }, { status: 400 });
    const LABEL: Record<string, string> = { agent: "agent", loan_officer: "loan officer", staff: "client coordinator", title: "title contact", inspector: "inspector", other: "professional" };

    const { data: cur } = await admin.from("assignments")
      .select("id, professional_id, profiles:professional_id (first_name, last_name)")
      .eq("file_id", fileId).eq("role", role).is("released_at", null);
    const curFull = (c: any) => `${c?.profiles?.first_name ?? ""} ${c?.profiles?.last_name ?? ""}`.trim();

    if (action === "unassign") {
      await admin.from("assignments").update({ released_at: new Date().toISOString() }).eq("file_id", fileId).eq("role", role).is("released_at", null);
      await logEvent({ fileId, profileId: user.id, actor: "professional", type: "assignment.removed", payload: { role, professional: curFull(cur?.[0]) } });
      return NextResponse.json({ ok: true });
    }

    const sameAgain = (cur ?? []).some((c: any) => c.professional_id === payload.professionalId);
    if (!sameAgain) {
      await admin.from("assignments").update({ released_at: new Date().toISOString() }).eq("file_id", fileId).eq("role", role).is("released_at", null);
      const { error } = await admin.from("assignments").insert({ file_id: fileId, professional_id: payload.professionalId, role, is_primary: true });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: pro } = await admin
      .from("profiles").select("first_name, last_name, phone, email, company, license_number")
      .eq("id", payload.professionalId).single();
    const full = `${pro?.first_name} ${pro?.last_name ?? ""}`.trim();
    const prev = !sameAgain && cur?.length ? curFull(cur[0]) : "";
    const isLO = role === "loan_officer";
    const contact = `${pro?.phone ? `Reach them at ${pro.phone}` : ""}${pro?.phone && pro?.email ? " or " : ""}${pro?.email ?? ""}.`;
    const intro = sameAgain
      ? `A reminder: ${full} is your ${LABEL[role]}${pro?.company ? ` at ${pro.company}` : ""}. ${contact}`
      : `${full} is now your ${LABEL[role]}${prev ? `, taking over from ${prev}` : ""}` +
        `${pro?.company ? ` at ${pro.company}` : ""}${isLO && pro?.license_number ? ` (NMLS ${pro.license_number})` : ""}. ` +
        `${isLO ? "They'll walk you through your pre-approval. " : ""}${contact}`;

    if (payload.notifyClient !== false) {
      await admin.from("messages").insert({ file_id: fileId, author_kind: "professional", author_id: user.id, body: intro });
      await notify("team_message", fileId, { body: intro, author: await name() });
    }
    await logEvent({ fileId, profileId: user.id, actor: "professional", type: sameAgain ? "assignment.reintroduced" : prev ? "assignment.changed" : "assignment.created",
      payload: { role, professional: full, replaced: prev || undefined, introduced: payload.notifyClient !== false } });
    return NextResponse.json({ ok: true });
  }

  if (action === "report") {
    const { data: rf } = await supabase.from("files").select("journey").eq("id", fileId).single();
    if (!rf || !["sell", "listing"].includes(rf.journey))
      return NextResponse.json({ error: "Value reports are only for sellers and rental-property owners." }, { status: 400 });
    // A licensed human owns the numbers. prepared_by is who signs off.
    const { error } = await supabase.from("reports").insert({
      file_id: fileId, kind: payload.kind ?? "cma",
      low_value: payload.low ? Number(String(payload.low).replace(/[^0-9.]/g, "")) : null,
      high_value: payload.high ? Number(String(payload.high).replace(/[^0-9.]/g, "")) : null,
      recommended_value: payload.recommended ? Number(String(payload.recommended).replace(/[^0-9.]/g, "")) : null,
      narrative: payload.narrative ?? null,
      prepared_by: user.id,
      delivered_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 403 });

    const { data: file } = await supabase.from("files").select("journey, stage_index").eq("id", fileId).single();
    if (file && file.stage_index < 2) await supabase.from("files").update({ stage_index: 2 }).eq("id", fileId);

    await admin.from("messages").insert({
      file_id: fileId, author_kind: "professional", author_id: user.id,
      body: `Your ${payload.kind === "rent_analysis" ? "comparable rental analysis" : "value report"} is ready — ` +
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
