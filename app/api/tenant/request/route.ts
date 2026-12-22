import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { verifyTenant } from "@/lib/tenantToken";
import { isService, serviceLabel, OPEN_STATUSES } from "@/lib/services";
import { notifyServiceRequest } from "@/lib/serviceNotify";

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-10) || null;

/** A tenant opens a service request from the signed link their property manager sent. No sign-in. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const fileId = verifyTenant(String(b.token ?? ""));
  if (!fileId) return NextResponse.json({ error: "This link has expired. Ask your property manager for a new one." }, { status: 401 });
  if (!isService(b.service)) return NextResponse.json({ error: "Pick what you need help with." }, { status: 400 });
  const name = String(b.name ?? "").trim().slice(0, 120);
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  if (!name) return NextResponse.json({ error: "Add your name so we know who to call." }, { status: 400 });
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "That email doesn't look right." }, { status: 400 });
  const phone = digits(b.phone);
  if (!phone && !email) return NextResponse.json({ error: "Add a phone number or email so we can reach you." }, { status: 400 });

  const db = supabaseAdmin();
  const { data: f } = await db.from("files").select("id, owner_id, journey, status").eq("id", fileId).single();
  if (!f || f.journey !== "listing" || f.status === "lost") return NextResponse.json({ error: "This link isn't active anymore." }, { status: 404 });
  const { data: open } = await db.from("service_requests").select("id").eq("file_id", f.id).eq("service", b.service).in("status", OPEN_STATUSES).limit(1);
  if (open?.length) return NextResponse.json({ ok: true, existing: true });

  const note = String(b.note ?? "").trim().slice(0, 1500) || null;
  const { data: row, error } = await db.from("service_requests").insert({
    owner_id: f.owner_id, file_id: f.id, service: b.service, note, requested_by: "tenant",
    requester_name: name, requester_email: email || null, requester_phone: phone,
  }).select("id").single();
  if (error || !row) return NextResponse.json({ error: "We couldn't send that. Please try again." }, { status: 400 });
  await db.from("messages").insert({ file_id: f.id, author_kind: "system", body: `${name} (tenant) requested ${serviceLabel(b.service)}. We'll send a quote.` });
  await logEvent({ fileId: f.id, actor: "client", type: "service.requested", payload: { service: b.service, id: row.id, by: "tenant" } });
  await notifyServiceRequest(row.id);
  return NextResponse.json({ ok: true });
}
