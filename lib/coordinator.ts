import { supabaseAdmin } from "@/lib/supabase/server";
import { renderEmail } from "@/lib/emailTemplate";
import { deliver, site } from "@/lib/notify";
import { answerFacts, contactFacts } from "@/lib/summary";
import { journey } from "@/lib/framework";
import { logEvent } from "@/lib/events";

/**
 * Every new file is assigned to the client coordinator (Joyce), who gets an email that she has a new lead.
 * She is added as "staff" (client coordinator), so the agent and loan officer slots stay open for the real agent.
 * To use someone else, set COORDINATOR_EMAIL in Netlify. Safe to call twice: it never double-assigns or double-emails.
 */
async function coordinator() {
  const db = supabaseAdmin();
  const email = (process.env.COORDINATOR_EMAIL ?? "").trim().toLowerCase();
  const q = db.from("profiles").select("id, email, first_name, last_name").eq("active", true).in("role", ["staff", "admin"]);
  const { data } = email ? await q.ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).limit(1) : await q.ilike("first_name", "joyce").eq("role", "staff").limit(1);
  return (data?.[0] as { id: string; email: string; first_name: string; last_name: string | null } | undefined) ?? null;
}

export async function assignCoordinator(fileId: string, opts: { note?: string; extra?: [string, string][] } = {}) {
  try {
    const db = supabaseAdmin();
    const who = await coordinator();
    if (!who) { console.error("coordinator not found (no active staff user named Joyce, and no COORDINATOR_EMAIL)"); return; }

    const { data: have } = await db.from("assignments").select("id").eq("file_id", fileId).eq("role", "staff").is("released_at", null).limit(1);
    if (have?.length) return;   // someone is already the coordinator on this file
    const { error } = await db.from("assignments").insert({ file_id: fileId, professional_id: who.id, role: "staff", is_primary: true });
    if (error) { console.error("coordinator assign failed", error.message); return; }
    await logEvent({ fileId, profileId: who.id, actor: "system", type: "assignment.created", payload: { role: "staff", via: "auto_coordinator" } });

    const { data: f } = await db.from("files").select("file_number, journey, owner_id, data, created_at").eq("id", fileId).single();
    if (!f) return;
    const { data: o } = await db.from("profiles").select("first_name, last_name, email, phone, sms_consent").eq("id", f.owner_id).single();
    if (!o) return;
    const name = [o.first_name, o.last_name].filter((x: string | null) => x && x !== "Friend").join(" ") || o.email;
    const goal = journey(f.journey).label;
    const mail = renderEmail({
      audience: "team", preheader: `${name} · ${goal} · ${f.file_number}`, eyebrow: "New lead assigned to you",
      headline: `${name} is yours`, sub: `${goal} · ${f.file_number}`,
      greeting: `Hi ${who.first_name},`,
      paragraphs: [`A new file was just opened and assigned to you as the client coordinator. ${opts.note ?? "Reach out, make sure they feel looked after, and get them matched with an agent."}`],
      facts: [["File", `${f.file_number} · ${goal}`], ...contactFacts(o as any), ...(opts.extra ?? []), ...answerFacts(f.journey, (f.data as any) ?? {})],
      cta: { label: "Open the file", url: `${site()}/admin/file/${fileId}` },
    });
    await deliver("coordinator_assigned", fileId, { to: who.email.toLowerCase(), subject: `New lead assigned to you: ${name} (${goal})`, text: mail.text, html: mail.html });
  } catch (e) {
    console.error("coordinator step failed", e);   // never block a client from opening a file
  }
}
