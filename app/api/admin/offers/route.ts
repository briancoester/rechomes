import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

const STATUSES = ["received", "countered", "accepted", "rejected", "withdrawn", "expired"];
const num = (v: any) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));
const int = (v: any) => { const n = num(v); return n === null ? null : Math.round(n); };
const txt = (v: any, n = 300) => { const s = String(v ?? "").trim().slice(0, n); return s || null; };
const bool = (v: any) => (v === true || v === "yes" ? true : v === false || v === "no" ? false : null);

/** Staff log and maintain offers received on a file. RLS limits everything to files the person can see. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!me || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const b = await req.json();
  const { data: file } = await supabase.from("files").select("id, owner_id").eq("id", b.fileId).single();
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });

  if (b.action === "create") {
    const o = b.offer ?? {};
    const amount = num(o.amount);
    if (!amount || amount <= 0) return NextResponse.json({ error: "Enter the offer amount." }, { status: 400 });
    const row = {
      file_id: file.id, created_by: user.id, amount,
      received_on: /^\d{4}-\d{2}-\d{2}$/.test(o.received_on) ? o.received_on : undefined,
      buyer_name: txt(o.buyer_name), buyer_agent: txt(o.buyer_agent), financing: txt(o.financing, 60),
      emd: num(o.emd), emd_due_days: int(o.emd_due_days),
      closing_date: /^\d{4}-\d{2}-\d{2}$/.test(o.closing_date) ? o.closing_date : null,
      inspection_days: int(o.inspection_days), financing_days: int(o.financing_days),
      appraisal_contingency: bool(o.appraisal_contingency), sale_contingency: bool(o.sale_contingency),
      seller_concessions: num(o.seller_concessions),
      expires_at: o.expires_at ? new Date(o.expires_at).toISOString() : null,
      status: STATUSES.includes(o.status) ? o.status : "received", notes: txt(o.notes, 2000),
    };
    const { data, error } = await supabase.from("offers").insert(row).select("id").single();
    if (error || !data) return NextResponse.json({ error: error?.message ?? "Could not save." }, { status: 400 });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "offer.logged", payload: { amount, offer_id: data.id } });
    return NextResponse.json({ ok: true, id: data.id });
  }

  if (b.action === "send") {
    const { data: o } = await supabase.from("offers").select("id").eq("id", b.offerId).eq("file_id", file.id).is("deleted_at", null).single();
    if (!o) return NextResponse.json({ error: "Offer not found." }, { status: 404 });
    await notify("offer_received", file.id, { offerId: o.id, body: typeof b.message === "string" ? b.message.slice(0, 1500) : undefined });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "offer.emailed", payload: { offer_id: o.id } });
    return NextResponse.json({ ok: true });
  }

  if (b.action === "status") {
    if (!STATUSES.includes(b.status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    const { error } = await supabase.from("offers").update({ status: b.status, updated_at: new Date().toISOString() }).eq("id", b.offerId).eq("file_id", file.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "offer.status", payload: { offer_id: b.offerId, status: b.status } });
    return NextResponse.json({ ok: true });
  }

  if (b.action === "delete") {
    const { error } = await supabase.from("offers").update({ deleted_at: new Date().toISOString() }).eq("id", b.offerId).eq("file_id", file.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "offer.removed", payload: { offer_id: b.offerId } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
