import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Resend tells us what happened to each email. Every call is signed (Svix), and unsigned calls are refused. */
function verify(id: string, ts: string, body: string, sigHeader: string, secret: string) {
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!isFinite(age) || age > 60 * 10) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest();
  return sigHeader.split(" ").some((part) => {
    const [v, sig] = part.split(",");
    if (v !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Not set up" }, { status: 503 });
  const body = await req.text();
  const id = req.headers.get("svix-id") ?? "", ts = req.headers.get("svix-timestamp") ?? "", sig = req.headers.get("svix-signature") ?? "";
  if (!id || !ts || !sig || !verify(id, ts, body, sig, secret)) return NextResponse.json({ error: "Bad signature" }, { status: 401 });

  let ev: any; try { ev = JSON.parse(body); } catch { return NextResponse.json({ error: "Bad body" }, { status: 400 }); }
  const type = String(ev?.type ?? "");
  const emailId = ev?.data?.email_id;
  if (!type.startsWith("email.") || !emailId) return NextResponse.json({ ok: true, ignored: true });

  const detail: any = {};
  if (ev.data?.click?.link) detail.link = String(ev.data.click.link).slice(0, 500);
  if (ev.data?.bounce) detail.bounce = { type: ev.data.bounce.type, subType: ev.data.bounce.subType, message: String(ev.data.bounce.message ?? "").slice(0, 300) };
  const { error } = await supabaseAdmin().from("email_events").upsert(
    { provider_id: emailId, type: type.replace("email.", ""), occurred_at: ev.created_at ?? ev.data?.created_at ?? new Date().toISOString(), detail },
    { onConflict: "provider_id,type", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });   // Resend retries on a 500
  return NextResponse.json({ ok: true });
}
