import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notifyServiceQuote, notifyServiceRequest } from "@/lib/serviceNotify";
import { isService, serviceLabel, OPEN_STATUSES } from "@/lib/services";

const SET = ["scheduled", "done", "cancelled", "new"];

/** Staff side: send a quote, or move a request along. Visibility is decided by RLS on the read below. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const b = await req.json().catch(() => ({}));

  // Staff open a request for a client from the file: optional details, optional quote sent right away.
  if (b.action === "create") {
    if (!["staff", "admin"].includes(me.role)) return NextResponse.json({ error: "Only the office can open a request for a client." }, { status: 403 });
    if (!isService(b.service)) return NextResponse.json({ error: "Pick a service." }, { status: 400 });
    const { data: f } = await supabase.from("files").select("id, owner_id").eq("id", String(b.fileId ?? "")).maybeSingle();
    if (!f) return NextResponse.json({ error: "File not found" }, { status: 404 });
    const dbA = supabaseAdmin();
    const { data: open } = await dbA.from("service_requests").select("id").eq("file_id", f.id).eq("service", b.service).in("status", OPEN_STATUSES).limit(1);
    if (open?.length) return NextResponse.json({ error: `There's already an open ${serviceLabel(b.service).toLowerCase()} request on this file.` }, { status: 409 });
    const note = String(b.note ?? "").trim().slice(0, 1500) || null;
    const amount = Number(String(b.amount ?? "").replace(/[^0-9.]/g, ""));
    const quoting = !!String(b.amount ?? "").trim();
    if (quoting && (!isFinite(amount) || amount <= 0 || amount > 10_000_000)) return NextResponse.json({ error: "Enter the quote amount in dollars." }, { status: 400 });
    const now = new Date().toISOString();
    const { data: row, error } = await dbA.from("service_requests").insert({
      owner_id: f.owner_id, file_id: f.id, service: b.service, note, requested_by: "staff",
      ...(quoting ? { status: "quoted", quote_amount: amount, quote_note: String(b.quoteNote ?? "").trim().slice(0, 1500) || null, quoted_at: now, quoted_by: user.id } : {}),
    }).select("id").single();
    if (error || !row) return NextResponse.json({ error: "That didn't save. Please try again." }, { status: 400 });
    await logEvent({ fileId: f.id, profileId: user.id, actor: "professional", type: "service.requested", payload: { service: b.service, id: row.id, by: "staff" } });
    await notifyServiceRequest(row.id);   // office, assigned team, owner and primary tenant
    if (quoting) await notifyServiceQuote(row.id);
    return NextResponse.json({ ok: true, id: row.id });
  }

  const { data: r } = await supabase.from("service_requests").select("id, file_id, owner_id").eq("id", String(b.id ?? "")).maybeSingle();
  if (!r) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  const db = supabaseAdmin();

  if (b.action === "quote") {
    const amount = Number(String(b.amount ?? "").replace(/[^0-9.]/g, ""));
    if (!isFinite(amount) || amount <= 0 || amount > 10_000_000) return NextResponse.json({ error: "Enter the quote amount in dollars." }, { status: 400 });
    const note = String(b.note ?? "").trim().slice(0, 1500);
    await db.from("service_requests").update({
      status: "quoted", quote_amount: amount, quote_note: note || null, quoted_at: new Date().toISOString(), quoted_by: user.id, updated_at: new Date().toISOString(),
    }).eq("id", r.id);
    await logEvent({ fileId: r.file_id, profileId: user.id, actor: "professional", type: "service.quoted", payload: { id: r.id, amount } });
    await notifyServiceQuote(r.id);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "status" && SET.includes(b.status)) {
    await db.from("service_requests").update({ status: b.status, updated_at: new Date().toISOString() }).eq("id", r.id);
    await logEvent({ fileId: r.file_id, profileId: user.id, actor: "professional", type: `service.${b.status}`, payload: { id: r.id } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
