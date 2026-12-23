import { assignCoordinator } from "@/lib/coordinator";
import { NextResponse } from "next/server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { sheetForEmail } from "@/lib/calc/emailSheet";
import { renderEmail } from "@/lib/emailTemplate";
import { deliver, site, office, hi } from "@/lib/notify";
import { logEvent } from "@/lib/events";
import { journey, FRAMEWORK_VERSION } from "@/lib/framework";

/**
 * Public calculators: anyone can fill in a sheet. Saving it needs a name and email. That creates a free account,
 * opens a file for the right goal, stores the sheet (version 1) and emails a copy with a link into the portal.
 * The answer is the same whether or not the email already has an account, so this can't be used to look people up.
 */
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "seller" ? "seller" : b.kind === "buyer" ? "buyer" : null;
  const email = clip(b.email, 120).toLowerCase();
  const first = clip(b.first, 60), last = clip(b.last, 60), phone = clip(b.phone, 25);
  const inputs = b.inputs && typeof b.inputs === "object" && !Array.isArray(b.inputs) ? b.inputs : null;
  if (!kind || !inputs || JSON.stringify(inputs).length > 30_000) return NextResponse.json({ error: "That sheet is missing something." }, { status: 400 });
  if (!first || !last || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ error: "Please enter your first name, last name and a valid email." }, { status: 400 });
  // Bots fill the hidden box or submit instantly; they get a normal-looking answer and nothing happens.
  if (b.website || Number(b.ms) < 1500) return NextResponse.json({ ok: true });

  const admin = supabaseAdmin();
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count: recent } = await admin.from("email_log").select("id", { count: "exact", head: true }).eq("kind", "calc_sheet").eq("recipient", email).gte("created_at", since);
  if ((recent ?? 0) >= 5) return NextResponse.json({ error: "We've already sent you several copies. Please check your email, or try again in an hour." }, { status: 429 });

  let sheet: ReturnType<typeof sheetForEmail>;
  try { sheet = sheetForEmail(kind, inputs); } catch { return NextResponse.json({ error: "Some of the numbers didn't look right. Please check them and try again." }, { status: 400 }); }

  // Who is this? A signed-in person saving under their own email adds to their account; anyone else only creates a new one.
  const { data: { user: viewer } } = await supabaseServer().auth.getUser();
  const { data: existing } = await admin.from("profiles").select("id, role, first_name").ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).maybeSingle();
  const signedInAsThem = !!(viewer && existing && viewer.id === existing.id);

  const j = kind === "buyer" ? "buy" : "sell";
  let fileId: string | null = null, fileNumber: string | null = null, sheetId: string | null = null, link = `${site()}/`, ctaLabel = "Sign in to My.REC.Homes", isNew = false, userId: string | null = null;

  if (!existing || (signedInAsThem && existing.role === "client")) {
    if (existing) userId = existing.id;
    else {
      const attr: Record<string, string> = {};
      if (b.attr && typeof b.attr === "object") for (const [k, v] of Object.entries(b.attr)) if (typeof v === "string") attr[k.slice(0, 30)] = v.slice(0, 200);
      const { data: created, error } = await admin.auth.admin.createUser({
        email, email_confirm: true,
        user_metadata: { first_name: first, last_name: last, phone, signup_source: `my.rec.homes/calculators/${kind}`, signup_goals: [j], ...attr },
      });
      if (error || !created?.user) return NextResponse.json({ error: "We couldn't create your account just now. Please try again." }, { status: 500 });
      userId = created.user.id; isNew = true;
      await admin.from("profiles").update({ first_name: first, last_name: last, phone: phone || null, welcomed_at: new Date().toISOString() }).eq("id", userId);
    }

    // The right file: their open file for this goal, or a new one.
    const goals = kind === "buyer" ? ["buy", "finance"] : ["sell"];
    const { data: have } = existing
      ? await admin.from("files").select("id, file_number").eq("owner_id", userId).in("journey", goals).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null };
    if (have) { fileId = have.id; fileNumber = have.file_number; }
    else {
      const st = ["MD", "DC", "VA"].includes(String((sheet.i as any).state)) ? [(sheet.i as any).state] : undefined;
      const { data: file, error } = await admin.from("files").insert({
        owner_id: userId, journey: j, journey_version: FRAMEWORK_VERSION, data: { source: "calculator", ...(st ? { state: st } : {}) }, steps_done: 0, stage_index: 1,
      }).select("id, file_number").single();
      if (error || !file) return NextResponse.json({ error: "We couldn't save your sheet just now. Please try again." }, { status: 500 });
      fileId = file.id; fileNumber = file.file_number;
      const tasks = journey(j).tasks.map((label) => ({ file_id: file.id, label }));
      if (tasks.length) await admin.from("tasks").insert(tasks);
      await admin.from("messages").insert({ file_id: file.id, author_kind: "system", body: `Thanks ${first}. Your file is open as ${file.file_number}, with the ${kind === "buyer" ? "acquisition" : "net"} sheet you just saved. An agent will reach out soon. Message us here any time.` });
      await logEvent({ fileId: file.id, profileId: userId, actor: "client", type: "file.opened", payload: { journey: j, file_number: file.file_number, via: "calculator" } });
      await assignCoordinator(file.id, { note: `They saved a ${kind === "buyer" ? "buyer acquisition" : "seller net"} sheet on the public calculator, so they are warm. Reach out while it is fresh.`, extra: [["Calculator result", sheet.key], ["Price", sheet.price ? `$${Math.round(sheet.price).toLocaleString("en-US")}` : "Not entered"]] });
    }

    const name = sheet.location || (kind === "buyer" ? "Acquisition sheet" : "Net sheet");
    const { data: row, error: serr } = await admin.from("calc_sheets").insert({
      file_id: fileId, kind, name: name.slice(0, 80), inputs: sheet.i, summary: sheet.summary, created_by: userId, updated_by: userId,
    }).select("id").single();
    if (serr || !row) return NextResponse.json({ error: "We couldn't save your sheet just now. Please try again." }, { status: 500 });
    sheetId = row.id;
    await admin.from("calc_sheet_versions").insert({
      sheet_id: sheetId, file_id: fileId, kind, version_no: 1, name: name.slice(0, 80), inputs: sheet.i, summary: sheet.summary,
      note: "Saved from the public calculator", saved_by: userId, saved_by_name: `${first} ${last}`.trim(),
    });

    const next = `/sheet/${fileId}/${kind}?s=${sheetId}`;
    if (signedInAsThem) { link = `${site()}${next}`; ctaLabel = "Open my saved sheet"; }
    else {
      const { data: boss } = await admin.from("profiles").select("id").eq("role", "admin").eq("active", true).order("created_at").limit(1).maybeSingle();
      if (boss) {
        const { data: inv } = await admin.from("invites").insert({
          email, first_name: first, last_name: last, phone: phone || null, journey: j, prefill: { source: "calculator", next }, file_id: fileId, invited_by: boss.id,
        }).select("token").single();
        if (inv) { link = `${site()}/invite/${inv.token}`; ctaLabel = "Open my saved sheet"; }
      }
    }
  }

  const saved = !!sheetId;
  const mail = renderEmail({
    preheader: `${sheet.headline}: ${sheet.key}.`,
    eyebrow: "Your estimate",
    headline: sheet.headline,
    sub: sheet.location ? sheet.location : kind === "buyer" ? "Buyer's estimated closing costs" : "Seller's estimated net proceeds",
    greeting: `Hi ${hi(first)},`,
    paragraphs: [saved
      ? `Here is the sheet you just saved${isNew ? ", and your free My.REC.Homes account is ready" : ""}. Use the button to open it any time, change the numbers and save a new version. Every save is kept with its date, so you can see how things change.`
      : "Here is the sheet you just filled in. You already have a My.REC.Homes account. Sign in with this email address to keep your sheets on your file."],
    badge: sheet.badge,
    facts: sheet.facts,
    list: { title: sheet.listTitle, items: sheet.items },
    cta: { label: ctaLabel, url: link },
    services: true,
    fineprint: "These figures are estimates only and will change at final settlement. This is not a Loan Estimate or Closing Disclosure, a loan commitment, or tax or legal advice. Your lender and title company will give you exact numbers.",
  });
  await deliver("calc_sheet", fileId, { to: email, subject: `Your ${kind === "buyer" ? "acquisition" : "net"} sheet: ${sheet.key}`, text: mail.text, html: mail.html });

  const alert = renderEmail({
    audience: "team", preheader: `${first} ${last} saved a ${kind} sheet.`, eyebrow: "Calculator lead", headline: `${first} ${last} saved a ${kind === "buyer" ? "buyer acquisition" : "seller net"} sheet`,
    facts: [["Name", `${first} ${last}`], ["Email", email], ...(phone ? [["Phone", phone] as [string, string]] : []), ["Result", sheet.key], ["Price", sheet.price ? `$${Math.round(sheet.price).toLocaleString("en-US")}` : "Not entered"],
      ...(fileNumber ? [["File", fileNumber] as [string, string]] : []), ["Account", isNew ? "New account" : saved ? "Existing account" : "Existing account, not signed in (sheet emailed only)"]],
    cta: fileId ? { label: "Open the file", url: `${site()}/admin/file/${fileId}` } : undefined,
  });
  await deliver("calc_lead", fileId, { to: office(), subject: `Calculator lead: ${first} ${last} (${kind})`, text: alert.text, html: alert.html });

  return NextResponse.json({ ok: true });
}
