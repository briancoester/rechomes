import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { canEditProfile } from "@/lib/profileAuth";
import { SLUG_RE } from "@/lib/agent";

const SOCIAL = ["website", "facebook", "instagram", "linkedin", "x", "youtube", "tiktok", "zillow"];
const list = (v: unknown, max = 20) =>
  (Array.isArray(v) ? v : String(v ?? "").split(","))
    .map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, max);

/** Save the public agent page. Everything is validated here; the browser is never trusted. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await canEditProfile(body.id);
  if (auth.error) return auth.error;
  const id = auth.id!;

  const slug = String(body.slug ?? "").trim().toLowerCase();
  if (slug && !SLUG_RE.test(slug))
    return NextResponse.json({ error: "Your web address can use letters, numbers and dashes (3 to 40 characters)." }, { status: 400 });
  const first = String(body.first_name ?? "").trim().slice(0, 60);
  const last = String(body.last_name ?? "").trim().slice(0, 60);
  if (body.first_name !== undefined && !first) return NextResponse.json({ error: "Add a first name." }, { status: 400 });
  const publish = !!body.public_profile;
  if (publish && !slug) return NextResponse.json({ error: "Add a web address before publishing." }, { status: 400 });

  const email = String(body.public_email ?? "").trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    return NextResponse.json({ error: "That public email doesn't look right." }, { status: 400 });
  const phoneDigits = String(body.public_phone ?? "").replace(/\D/g, "");
  if (phoneDigits && !(phoneDigits.length === 10 || (phoneDigits.length === 11 && phoneDigits[0] === "1")))
    return NextResponse.json({ error: "Enter a 10-digit phone number, or leave it blank." }, { status: 400 });
  const yrs = body.years_experience === "" || body.years_experience == null ? null : Number(body.years_experience);
  if (yrs !== null && (!Number.isInteger(yrs) || yrs < 0 || yrs > 80))
    return NextResponse.json({ error: "Years of experience should be a number from 0 to 80." }, { status: 400 });

  const social: Record<string, string> = {};
  for (const k of SOCIAL) {
    const v = String(body.social?.[k] ?? "").trim();
    if (!v) continue;
    const url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; social[k] = u.toString().slice(0, 300); }
    catch { return NextResponse.json({ error: `The ${k} link doesn't look right.` }, { status: 400 }); }
  }

  const upd = {
    ...(body.first_name !== undefined ? { first_name: first, last_name: last || null } : {}),
    slug: slug || null,
    public_profile: publish,
    title: String(body.title ?? "").trim().slice(0, 80) || null,
    tagline: String(body.tagline ?? "").trim().slice(0, 140) || null,
    bio: String(body.bio ?? "").trim().slice(0, 2500) || null,
    brokerage: String(body.brokerage ?? "").trim().slice(0, 120) || null,
    license_number: String(body.license_number ?? "").trim().slice(0, 40) || null,
    service_areas: list(body.service_areas),
    specialties: list(body.specialties),
    languages: list(body.languages, 10),
    years_experience: yrs,
    public_phone: phoneDigits ? phoneDigits.slice(-10) : null,
    public_email: email.toLowerCase() || null,
    social,
  };
  const { error } = await supabaseAdmin().from("profiles").update(upd).eq("id", id);
  if (error)
    return NextResponse.json({ error: error.code === "23505" ? "That web address is already taken. Try another." : error.message }, { status: 400 });
  await logEvent({ profileId: auth.me!.id, actor: "professional", type: "agent_page.saved", payload: { target: id, published: publish, slug } });
  return NextResponse.json({ ok: true, slug: upd.slug });
}
