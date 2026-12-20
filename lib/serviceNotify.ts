import { supabaseAdmin } from "@/lib/supabase/server";
import { renderEmail } from "@/lib/emailTemplate";
import { deliver, hi, office, site } from "@/lib/notify";
import { money, serviceLabel } from "@/lib/services";

async function load(id: string) {
  const db = supabaseAdmin();
  const { data: r } = await db.from("service_requests").select("*").eq("id", id).single();
  if (!r) return null;
  const { data: o } = await db.from("profiles").select("first_name, last_name, email, phone, notify_email").eq("id", r.owner_id).single();
  if (!o) return null;
  let file: any = null; let team: string[] = [office()];
  if (r.file_id) {
    const { data: f } = await db.from("files").select("id, file_number, data").eq("id", r.file_id).single();
    file = f;
    const { data: asg } = await db.from("assignments").select("professional_id").eq("file_id", r.file_id).is("released_at", null);
    const ids = (asg ?? []).map((a: any) => a.professional_id);
    if (ids.length) {
      const { data: pros } = await db.from("profiles").select("email, active").in("id", ids);
      team = Array.from(new Set([...team, ...(pros ?? []).filter((p: any) => p.active !== false && p.email).map((p: any) => String(p.email).toLowerCase())]));
    }
  }
  const who = [o.first_name, o.last_name].filter((x: string | null) => x && x !== "Friend").join(" ") || o.email;
  const d = file?.data ?? {};
  const address = [d.street, d.city, d.state, d.zip].filter(Boolean).join(", ");
  return { r, o, file, team, who, address, label: serviceLabel(r.service) };
}

const phone = (p?: string | null) => { const d = (p || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || ""; };

/** New request: alert the office (and the file's team) and send the client a receipt. `update` is a note added afterwards. */
export async function notifyServiceRequest(id: string, update = false) {
  try {
    const c = await load(id); if (!c) return;
    const a = renderEmail({
      audience: "team", preheader: `${c.who} asked for a ${c.label.toLowerCase()} quote.`,
      eyebrow: update ? "Request details added" : "Service request", headline: `${c.who} requested ${c.label}`,
      paragraphs: [update ? "They added details to their request." : "Send them a quote. It takes one tap in the requests queue."],
      ...(c.r.note ? { quote: c.r.note } : {}),
      facts: [["Service", c.label], ["Client", c.who], ["Phone", phone(c.o.phone) || "None on file"], ["Email", c.o.email],
        ...(c.address ? [["Property", c.address] as [string, string]] : []), ...(c.file ? [["File", c.file.file_number] as [string, string]] : [])],
      cta: { label: "Open the requests queue", url: `${site()}/admin/requests` },
    });
    const subject = `${update ? "Details added: " : "Service request: "}${c.label} from ${c.who}${update ? "" : " (quote needed)"}`;
    await Promise.all(c.team.map((to) => deliver(update ? "service_request_update" : "service_request", c.r.file_id, { to, subject, text: a.text, html: a.html }, update ? 10 : 0)));

    if (!update && c.o.notify_email !== false) {
      const w = renderEmail({
        preheader: `We got your ${c.label.toLowerCase()} request.`, eyebrow: "Request received", headline: `We're on your ${c.label.toLowerCase()} request.`,
        greeting: `Hi ${hi(c.o.first_name)},`, paragraphs: [`Thanks for asking. Someone from our team will send your quote shortly. If you have details to add, reply to this email or add them in your portal.`],
        cta: { label: "View my requests", url: `${site()}/portal#services` }, services: true,
      });
      await deliver("service_request_receipt", c.r.file_id, { to: c.o.email, subject: `We got your ${c.label.toLowerCase()} request`, text: w.text, html: w.html, replyTo: office() });
    }
  } catch (e) { console.error("service request notify failed", e); }
}

/** Staff sent a quote. */
export async function notifyServiceQuote(id: string) {
  try {
    const c = await load(id); if (!c) return;
    const w = renderEmail({
      preheader: `Your ${c.label.toLowerCase()} quote is ready: ${money(c.r.quote_amount)}.`, eyebrow: "Your quote", headline: `Your ${c.label.toLowerCase()} quote is ready.`,
      greeting: `Hi ${hi(c.o.first_name)},`,
      paragraphs: [c.r.quote_note?.trim() || "Review it below. If it works for you, accept it in your portal and we'll get it scheduled."],
      badge: { label: `${c.label} quote`, value: money(c.r.quote_amount) },
      cta: { label: "Review my quote", url: c.r.file_id ? `${site()}/file/${c.r.file_id}#services` : `${site()}/portal#services` },
    });
    await deliver("service_quote", c.r.file_id, { to: c.o.email, subject: `Your ${c.label.toLowerCase()} quote: ${money(c.r.quote_amount)}`, text: w.text, html: w.html, replyTo: office() });
  } catch (e) { console.error("quote notify failed", e); }
}

/** Client accepted or declined the quote. */
export async function notifyServiceAnswer(id: string, accepted: boolean) {
  try {
    const c = await load(id); if (!c) return;
    const a = renderEmail({
      audience: "team", preheader: `${c.who} ${accepted ? "accepted" : "declined"} the ${c.label.toLowerCase()} quote.`,
      eyebrow: "Quote " + (accepted ? "accepted" : "declined"), headline: `${c.who} ${accepted ? "accepted" : "declined"} the ${c.label.toLowerCase()} quote`,
      paragraphs: [accepted ? "Schedule the work and mark it scheduled in the requests queue." : "Follow up if you'd like to adjust the quote."],
      facts: [["Service", c.label], ["Quote", money(c.r.quote_amount)], ["Client", c.who], ["Phone", phone(c.o.phone) || "None on file"], ...(c.address ? [["Property", c.address] as [string, string]] : [])],
      cta: { label: "Open the requests queue", url: `${site()}/admin/requests` },
    });
    await Promise.all(c.team.map((to) => deliver("service_answer", c.r.file_id, { to, subject: `Quote ${accepted ? "accepted" : "declined"}: ${c.label} (${c.who})`, text: a.text, html: a.html })));
  } catch (e) { console.error("answer notify failed", e); }
}
