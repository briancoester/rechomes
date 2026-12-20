import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { isService, serviceLabel, OPEN_STATUSES } from "@/lib/services";
import { notifyServiceAnswer, notifyServiceRequest } from "@/lib/serviceNotify";

/** Client side of service requests: one tap to ask, optional details, accept or decline a quote. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const db = supabaseAdmin();
  const action = String(b.action ?? "create");

  if (action === "create") {
    if (!isService(b.service)) return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    let fileId: string | null = null;
    if (b.fileId) {
      const { data: f } = await supabase.from("files").select("id").eq("id", b.fileId).eq("owner_id", user.id).maybeSingle();
      if (!f) return NextResponse.json({ error: "File not found" }, { status: 404 });
      fileId = f.id;
    }
    // A second tap on the same service while one is open returns the first, so nobody is asked twice.
    let q = db.from("service_requests").select("id, service, status, note, created_at").eq("owner_id", user.id).eq("service", b.service).in("status", OPEN_STATUSES);
    q = fileId ? q.eq("file_id", fileId) : q.is("file_id", null);
    const { data: open } = await q.order("created_at", { ascending: false }).limit(1);
    if (open?.length) return NextResponse.json({ ok: true, id: open[0].id, existing: true });

    const { data: row, error } = await db.from("service_requests").insert({ owner_id: user.id, file_id: fileId, service: b.service }).select("id").single();
    if (error || !row) return NextResponse.json({ error: "We couldn't send that. Please try again." }, { status: 400 });
    if (fileId)
      await db.from("messages").insert({ file_id: fileId, author_kind: "system", body: `You requested ${serviceLabel(b.service)}. We'll send your quote shortly. Add any details below if you'd like.` });
    await logEvent({ fileId, profileId: user.id, actor: "client", type: "service.requested", payload: { service: b.service, id: row.id } });
    await notifyServiceRequest(row.id);
    return NextResponse.json({ ok: true, id: row.id });
  }

  // The rest act on one of the caller's own requests.
  const { data: r } = await db.from("service_requests").select("id, owner_id, file_id, status, service").eq("id", String(b.id ?? "")).maybeSingle();
  if (!r || r.owner_id !== user.id) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  if (action === "note") {
    const note = String(b.note ?? "").trim().slice(0, 1500);
    if (!note) return NextResponse.json({ error: "Add a few words first." }, { status: 400 });
    await db.from("service_requests").update({ note, updated_at: new Date().toISOString() }).eq("id", r.id);
    await logEvent({ fileId: r.file_id, profileId: user.id, actor: "client", type: "service.details", payload: { id: r.id } });
    await notifyServiceRequest(r.id, true);
    return NextResponse.json({ ok: true });
  }
  if (action === "accept" || action === "decline") {
    if (r.status !== "quoted") return NextResponse.json({ error: "There's no quote to answer right now." }, { status: 409 });
    const accepted = action === "accept";
    await db.from("service_requests").update({ status: accepted ? "accepted" : "declined", updated_at: new Date().toISOString() }).eq("id", r.id);
    await logEvent({ fileId: r.file_id, profileId: user.id, actor: "client", type: accepted ? "service.accepted" : "service.declined", payload: { id: r.id } });
    await notifyServiceAnswer(r.id, accepted);
    return NextResponse.json({ ok: true });
  }
  if (action === "cancel") {
    if (!["new", "quoted"].includes(r.status)) return NextResponse.json({ error: "That one is already underway. Message us to change it." }, { status: 409 });
    await db.from("service_requests").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", r.id);
    await logEvent({ fileId: r.file_id, profileId: user.id, actor: "client", type: "service.cancelled", payload: { id: r.id } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
