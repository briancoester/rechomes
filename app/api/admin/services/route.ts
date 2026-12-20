import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notifyServiceQuote } from "@/lib/serviceNotify";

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
