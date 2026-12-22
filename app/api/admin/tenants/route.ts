import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { signTenant } from "@/lib/tenantToken";
import { renderEmail } from "@/lib/emailTemplate";
import { deliver, office, site, hi } from "@/lib/notify";

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-10) || null;
const money = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^0-9.]/g, "")); return String(v ?? "").trim() && isFinite(n) ? n : null; };
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);

/** Tenants and lease terms on a rental-property (listing) file. Staff only to change; everyone on the file can read. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin"].includes(me.role)) return NextResponse.json({ error: "Only the office can change tenant details." }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const { data: file } = await supabase.from("files").select("id, journey").eq("id", String(b.fileId ?? "")).maybeSingle();
  if (!file || file.journey !== "listing") return NextResponse.json({ error: "Tenants are for rental-property files." }, { status: 404 });
  const db = supabaseAdmin();

  if (b.action === "add" || b.action === "update") {
    const name = String(b.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Add the tenant's name." }, { status: 400 });
    const email = String(b.email ?? "").trim().toLowerCase() || null;
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 });
    const row = { name, email, phone: digits(b.phone), notes: String(b.notes ?? "").trim().slice(0, 500) || null, is_primary: !!b.isPrimary };
    if (row.is_primary) await db.from("tenants").update({ is_primary: false }).eq("file_id", file.id);
    const q = b.action === "add" ? db.from("tenants").insert({ ...row, file_id: file.id }) : db.from("tenants").update(row).eq("id", String(b.id)).eq("file_id", file.id);
    const { error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: b.action === "add" ? "tenant.added" : "tenant.updated", payload: { name } });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "remove") {
    await db.from("tenants").update({ deleted_at: new Date().toISOString() }).eq("id", String(b.id)).eq("file_id", file.id);
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "tenant.removed" });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "lease") {
    const t = b.terms ?? {};
    const row = {
      file_id: file.id, monthly_rent: money(t.monthlyRent), security_deposit: money(t.securityDeposit), pet_deposit: money(t.petDeposit),
      rent_due_day: Math.min(28, Math.max(1, Number(t.rentDueDay) || 0)) || null,
      lease_start: date(t.leaseStart), lease_end: date(t.leaseEnd), renewal_date: date(t.renewalDate),
      notes: String(t.notes ?? "").trim().slice(0, 1000) || null, updated_at: new Date().toISOString(),
    };
    const { error } = await db.from("lease_terms").upsert(row, { onConflict: "file_id" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "lease.updated", payload: { rent: row.monthly_rent, renewal: row.renewal_date } });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "send_link") {
    const { data: t } = await db.from("tenants").select("name, email").eq("id", String(b.id)).eq("file_id", file.id).is("deleted_at", null).maybeSingle();
    if (!t?.email) return NextResponse.json({ error: "Add this tenant's email first." }, { status: 400 });
    const w = renderEmail({
      preheader: "Your link to request repairs and other service.", eyebrow: "Service requests", headline: "Need something fixed? Tell us here.",
      greeting: `Hi ${hi(t.name.split(" ")[0])},`,
      paragraphs: ["Use this link any time you need a repair, paint or other help at your home. It takes a minute, and our team follows up with next steps.", "Save this email so you can find the link again."],
      cta: { label: "Request service", url: `${site()}/tenant/${signTenant(file.id)}` },
    });
    await deliver("tenant_link", file.id, { to: t.email, subject: "Your link to request service", text: w.text, html: w.html, replyTo: office() });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "tenant.link_sent", payload: { name: t.name } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
