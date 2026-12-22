import { supabaseAdmin } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { journey } from "@/lib/framework";
import { renderEmail, type Spec } from "@/lib/emailTemplate";
import { sendSms } from "@/lib/sms";
import { signCheckin } from "@/lib/checkinToken";
import { answerFacts, contactFacts } from "@/lib/summary";
import { signTour } from "@/lib/tourToken";
import { offerFacts, usd, offerDay, OFFER_STATUS, type OfferRow } from "@/lib/offerText";

/**
 * Email notifications. Every function here swallows its own errors: a failed email must never
 * break the action that caused it. Each send is written to email_log (also how throttling works).
 * Office copies go to OFFICE_EMAIL (default solutions@rec.homes) plus whoever is assigned to the file.
 * The office is alerted on: new signup, journey (file) created, intake step saved, intake complete,
 * document uploaded, client message, note added, and stage changes.
 */

export const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
export const office = () => (process.env.OFFICE_EMAIL || "solutions@rec.homes").toLowerCase();

export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string; headers?: Record<string, string> };
type Ctx = {
  fileId: string; number: string; journeyKey: string; goal: string;
  owner: { id: string; first_name: string | null; last_name: string | null; email: string; notify_email: boolean; phone: string | null; sms_consent: boolean };
  team: string[]; data: Record<string, any>; searchLink: string | null;
};

export const hi = (n?: string | null) => (n && n !== "Friend" ? n : "there");
const nameOf = (o: Ctx["owner"]) => [o.first_name, o.last_name].filter((x) => x && x !== "Friend").join(" ") || o.email;
const preview = (s: string) => (s.length > 300 ? s.slice(0, 300) + "…" : s);

export async function deliver(kind: string, fileId: string | null, m: Mail, throttleMinutes = 0) {
  try {
    const db = supabaseAdmin();
    if (throttleMinutes) {
      const since = new Date(Date.now() - throttleMinutes * 60_000).toISOString();
      let q = db.from("email_log").select("id", { count: "exact", head: true })
        .eq("kind", kind).eq("recipient", m.to).gte("created_at", since).neq("status", "failed");
      if (fileId) q = q.eq("file_id", fileId);
      const { count } = await q;
      if (count) return;
    }
    const r = await sendEmail(m);
    await db.from("email_log").insert({
      kind, file_id: fileId, recipient: m.to, subject: m.subject,
      status: r.sent ? "sent" : process.env.RESEND_API_KEY ? "failed" : "logged",
      provider_id: (r as any).id ?? null,
    });
  } catch (e) {
    console.error("notify failed", kind, e);
  }
}

async function load(fileId: string): Promise<Ctx | null> {
  const db = supabaseAdmin();
  const { data: f } = await db.from("files").select("id, file_number, journey, owner_id, data, search_link").eq("id", fileId).single();
  if (!f) return null;
  const { data: owner } = await db.from("profiles")
    .select("id, first_name, last_name, email, notify_email, phone, sms_consent").eq("id", f.owner_id).single();
  if (!owner) return null;
  const { data: asg } = await db.from("assignments")
    .select("professional_id").eq("file_id", fileId).is("released_at", null);
  const ids = (asg ?? []).map((a: any) => a.professional_id);
  const { data: pros } = ids.length
    ? await db.from("profiles").select("email, active").in("id", ids)
    : { data: [] as any[] };
  const team = Array.from(new Set([
    office(), ...(pros ?? []).filter((p: any) => p.active !== false && p.email).map((p: any) => String(p.email).toLowerCase()),
  ]));
  return {
    fileId, number: f.file_number, journeyKey: f.journey, goal: journey(f.journey).label,
    owner: owner as Ctx["owner"], team, data: (f as any).data ?? {}, searchLink: ["buy", "rent"].includes(f.journey) ? (f as any).search_link ?? null : null,
  };
}

/** Contact details plus everything the client entered, for the summary tables in emails. */
const summaryOf = (c: Ctx): [string, string][] => [...contactFacts(c.owner), ...answerFacts(c.journeyKey, c.data)];


async function agentEmail(fileId: string): Promise<string | null> {
  const { data } = await supabaseAdmin().from("assignments").select("profiles:professional_id (email)")
    .eq("file_id", fileId).eq("role", "agent").is("released_at", null).limit(1);
  return (data?.[0] as any)?.profiles?.email ?? null;
}

/** The agent assigned to a file, by name, for emails that speak for them. */
async function agentName(fileId: string): Promise<string | null> {
  const { data } = await supabaseAdmin().from("assignments").select("profiles:professional_id (first_name, last_name)")
    .eq("file_id", fileId).eq("role", "agent").is("released_at", null).limit(1);
  const p: any = data?.[0]?.profiles;
  const n = p ? [p.first_name, p.last_name].filter((x: string) => x && x !== "Friend").join(" ") : "";
  return n || null;
}

const fileUrl = (c: Ctx) => `${site()}/file/${c.fileId}`;
const adminUrl = (c: Ctx) => `${site()}/admin/file/${c.fileId}`;

const toClient = (c: Ctx, kind: string, subject: string, spec: Spec, throttle = 0, optional = false, replyTo?: string) => {
  if (optional && !c.owner.notify_email) return Promise.resolve();
  const { html, text } = renderEmail({ services: true, ...(kind !== "search_link" && c.searchLink ? { searchLink: c.searchLink } : {}), ...spec });
  return deliver(kind, c.fileId, { to: c.owner.email, subject, text, html, replyTo }, throttle);
};

const toTeam = (c: Ctx, kind: string, subject: string, spec: Spec, throttle = 0) => {
  const { html, text } = renderEmail({ audience: "team", cta: { label: "Open the file", url: adminUrl(c) }, ...spec });
  return Promise.all(c.team.map((to) => deliver(kind, c.fileId, { to, subject, text, html }, throttle)));
};

export type Kind =
  | "file_opened" | "intake_complete" | "document_uploaded_by_client" | "document_uploaded_by_team"
  | "client_message" | "team_message" | "stage_changed" | "appointment_confirmed"
  | "note_added" | "file_updated" | "file_lost" | "file_snoozed" | "snooze_ended"
  | "docs_delivered" | "checkin" | "checkin_reply" | "tour_invite" | "tour_requested" | "tour_update" | "offer_received" | "renewal_reminder" | "search_link";

export async function notify(kind: Kind, fileId: string, extra: { body?: string; names?: string[]; stage?: string; title?: string; author?: string; step?: string; progress?: string; by?: string; offerId?: string } = {}) {
  try {
    const c = await load(fileId);
    if (!c) return;
    const who = nameOf(c.owner);
    const greeting = `Hi ${hi(c.owner.first_name)},`;
    const names = extra.names ?? [];
    const plural = names.length > 1;

    switch (kind) {
      case "file_opened":
        await toClient(c, kind, `Your file ${c.number} is open`, {
          preheader: `Your ${c.goal} file is open. An agent is being assigned.`,
          eyebrow: "You're in",
          headline: "Your file is open. Let's get moving.",
          sub: `We're setting you up for ${c.goal.toLowerCase()}.`,
          greeting,
          paragraphs: ["Thanks for getting started. An expert agent is being matched to you now and will be in touch."],
          badge: { label: "Your file number", value: c.number },
          stepsTitle: "What happens next",
          steps: ["We match you with an agent who fits your goal.", "You finish your profile so we can hit the ground running.", "Track every step, share documents, and message your team right here."],
          facts: answerFacts(c.journeyKey, c.data).length ? [["Goal", c.goal], ...summaryOf(c)] : undefined,
          cta: { label: "Open my file", url: fileUrl(c) },
        });
        await toTeam(c, kind, `New file ${c.number}: ${who} (${c.goal})`, {
          preheader: `${who} opened a ${c.goal} file.`, eyebrow: "New file", headline: `${who} just opened a file`,
          facts: [["File", c.number], ["Goal", c.goal], ...summaryOf(c)],
        });
        break;

      case "intake_complete":
        await toClient(c, kind, `Your profile is complete (${c.number})`, {
          preheader: "We have what we need. Your agent takes it from here.",
          eyebrow: "All set",
          headline: "You're set. Now we get to work.",
          greeting,
          paragraphs: [`We have everything we need to start on ${c.goal.toLowerCase()}. Your agent is reviewing your information.`, "Here is a copy of what you told us. If anything needs fixing, open your file and update it."],
          stepsTitle: "Coming up",
          facts: [["File", c.number], ["Goal", c.goal], ...summaryOf(c)],
          steps: ["Your agent reviews your profile and reaches out.", "Upload any documents you have. It speeds everything up.", "Watch your file move forward stage by stage."],
          cta: { label: "See my file", url: fileUrl(c) },
        });
        await toTeam(c, kind, `Intake complete: ${who} (${c.number})`, {
          preheader: `${who} finished the ${c.goal} intake.`, eyebrow: "Ready for review", headline: `${who} finished intake`,
          facts: [["File", c.number], ["Goal", c.goal], ...summaryOf(c)],
        });
        break;

      case "document_uploaded_by_client":
        await toClient(c, kind, `We got your document${plural ? "s" : ""} (${c.number})`, {
          preheader: "Received and stored securely.",
          eyebrow: "Received",
          headline: `Got it. ${plural ? "They're" : "It's"} safely stored.`,
          greeting,
          paragraphs: ["Thanks. Your team can see what you've shared, and nothing else."],
          list: { title: plural ? "Documents received" : "Document received", items: names },
          cta: { label: "View my documents", url: fileUrl(c) },
        }, 10);
        await toTeam(c, kind, `Document uploaded by ${who} (${c.number})`, {
          preheader: `${who} uploaded ${names.length} document${plural ? "s" : ""}.`, eyebrow: "New upload",
          headline: `${who} uploaded ${names.length} document${plural ? "s" : ""}`,
          list: { title: "Uploaded", items: names }, facts: [["File", c.number], ["Goal", c.goal]],
        }, 10);
        break;

      case "document_uploaded_by_team":
        await toClient(c, kind, `A new document is in your file (${c.number})`, {
          preheader: "Your team added to your file.", eyebrow: "New in your file",
          headline: "Your team added something for you.", greeting,
          list: { title: "Added", items: names }, cta: { label: "View it now", url: fileUrl(c) },
        }, 10, true);
        break;

      case "client_message":
        await toTeam(c, kind, `New message from ${who} (${c.number})`, {
          preheader: preview(extra.body ?? ""), eyebrow: "New message", headline: `${who} wrote to you`,
          quote: preview(extra.body ?? ""), facts: [["File", c.number], ["Goal", c.goal]],
          cta: { label: "Reply in the file", url: adminUrl(c) },
        }, 0);
        break;

      case "team_message":
        await toClient(c, kind, `New message about your file ${c.number}`, {
          preheader: preview(extra.body ?? ""), eyebrow: "From your team", headline: extra.author ? `${extra.author} sent you a message.` : "You have a new message.",
          greeting, quote: preview(extra.body ?? ""), cta: { label: "Read and reply", url: fileUrl(c) },
        }, 0, true);
        break;

      case "stage_changed":
        await toClient(c, kind, `Update on your file ${c.number}: ${extra.stage}`, {
          preheader: `Your file moved to ${extra.stage}.`, eyebrow: "Progress", headline: "Your file just moved forward.",
          greeting, badge: { label: "Now at", value: extra.stage ?? "" },
          paragraphs: ["See what's happening at this stage and what comes next."],
          cta: { label: "See what's next", url: fileUrl(c) },
        }, 0, true);
        await toTeam(c, "stage_alert", `Stage changed: ${c.number} is now ${extra.stage}`, {
          preheader: `${c.number} moved to ${extra.stage}.`, eyebrow: "File updated", headline: `${c.number} moved to ${extra.stage}`,
          facts: [["Client", who], ["Goal", c.goal], ["New stage", extra.stage ?? ""], ["Changed by", extra.by ?? "Team"], ["File", c.number]],
        });
        break;

      case "file_lost":
        await toTeam(c, kind, `File marked Lost Client: ${c.number} (${who})`, {
          preheader: `${c.number} was marked Lost Client.`, eyebrow: "Lost client", headline: `${c.number} marked Lost Client`,
          facts: [["Client", who], ["Email", c.owner.email], ["Goal", c.goal], ["Marked by", extra.by ?? "Team"], ["Reason", extra.body || "Not given"], ["File", c.number]],
        });
        break;

      case "file_snoozed":
        await toTeam(c, kind, `File snoozed 90 days: ${c.number} (${who})`, {
          preheader: `${c.number} is snoozed until ${extra.title}.`, eyebrow: "Snoozed", headline: `${c.number} snoozed for 90 days`,
          paragraphs: ["We'll email you and the client again when the snooze ends."],
          facts: [["Client", who], ["Goal", c.goal], ["Snoozed by", extra.by ?? "Team"], ["Wakes up", extra.title ?? ""], ["File", c.number]],
        });
        break;

      case "snooze_ended":
        await toClient(c, kind, `Still thinking about ${c.goal.toLowerCase()}? We're here`, {
          preheader: "Whenever you're ready, we can pick up right where we left off.",
          eyebrow: "Checking in",
          headline: "Ready to pick this back up?",
          greeting,
          paragraphs: [`A few months ago you asked us to pause your ${c.goal.toLowerCase()} file. Plans change and markets move, so we wanted to check in. Everything is saved exactly as you left it, and your team is ready when you are.`, "Reply in your file or tap below. It takes a minute to get moving again."],
          cta: { label: "Open my file", url: fileUrl(c) },
        }, 0, true);
        await toTeam(c, kind, `Re-engage: ${who}'s snooze ended (${c.number})`, {
          preheader: `${who}'s 90-day snooze is over. Time to reach out.`, eyebrow: "Re-engage", headline: `${who} is back on your list`,
          paragraphs: ["The 90-day snooze ended and the file is active again. The client was emailed. Follow up personally."],
          facts: [["Client", who], ["Email", c.owner.email], ["Goal", c.goal], ["File", c.number]],
        });
        break;

      case "docs_delivered": {
        await toClient(c, kind, `Your documents are ready (${c.number})`, {
          preheader: "Your team added documents to your file.", eyebrow: "Documents ready", headline: "Your documents are ready.", greeting,
          paragraphs: [extra.body?.trim() ? extra.body.trim() : "Your team just added these to your file. Sign in with your email to open them. They are stored there privately, so you can find them anytime."],
          list: { title: "Added", items: names }, cta: { label: "Open my documents", url: fileUrl(c) },
        });
        if (c.owner.sms_consent && c.owner.phone)
          await sendSms({ to: c.owner.phone, fileId: c.fileId, kind: "docs",
            body: `Real Estate Connection: ${names.length > 1 ? "your documents are" : "your " + (names[0] ?? "document") + " is"} ready. Open it here: ${fileUrl(c)} Reply STOP to opt out.` });
        break;
      }

      case "offer_received": {
        const db = supabaseAdmin();
        const { data: o } = await db.from("offers").select("*").eq("id", extra.offerId ?? "").eq("file_id", c.fileId).is("deleted_at", null).single();
        if (!o) break;
        const { data: od } = await db.from("documents").select("name").eq("offer_id", o.id).is("deleted_at", null).order("created_at");
        const docNames = (od ?? []).map((x: any) => x.name);
        const addr = String(c.data?.street ?? "").trim();
        const row = o as unknown as OfferRow;
        const decided = row.status !== "received";
        const subject = decided ? `Update on your offer: ${usd(row.amount)} ${addr ? "on " + addr : ""}`.trim() + ` (${c.number})` : `You received an offer: ${usd(row.amount)}${addr ? " on " + addr : ""} (${c.number})`;
        await toClient(c, kind, subject, {
          preheader: `${usd(row.amount)}, closing ${offerDay(row.closing_date) || "date to be set"}. Terms and documents are in your file.`,
          eyebrow: decided ? `Offer ${OFFER_STATUS[row.status].toLowerCase()}` : "New offer",
          headline: decided ? `Your ${usd(row.amount)} offer is ${OFFER_STATUS[row.status].toLowerCase()}.` : `You received an offer of ${usd(row.amount)}.`,
          greeting,
          paragraphs: [
            extra.body?.trim() ? extra.body.trim() : (decided ? "Here is where this offer stands, with its terms." : `An offer came in on ${addr || "your home"}. Here are the terms. Your agent will walk through them with you and answer questions.`),
            "Sign in to your file to open the full offer and every attached document. They are stored there privately.",
          ],
          facts: offerFacts(row),
          ...(docNames.length ? { list: { title: "In your file", items: docNames } } : {}),
          cta: { label: "View the offer and documents", url: `${fileUrl(c)}#offers` }, services: false,
          fineprint: "This summary is for your convenience. The signed documents control.",
        }, 0, false, (await agentEmail(c.fileId)) ?? undefined);
        await db.from("offers").update({ client_emailed_at: new Date().toISOString() }).eq("id", o.id);
        break;
      }

      case "checkin": {
        const link = `${site()}/checkin/${signCheckin(c.fileId)}`;
        await toClient(c, kind, `Quick check-in on your ${c.goal.toLowerCase()} (${c.number})`, {
          preheader: "Still on track? Tell us in one tap, or snooze for 90 days.",
          eyebrow: "Checking in",
          headline: "How are things going?",
          greeting,
          paragraphs: [
            `It's been a little while, so we're checking in on your ${c.goal.toLowerCase()} file. Your file is still open and everything is saved.`,
            "Tap below to tell us where things stand: still on track, ready to move, plans changed, or snooze for 90 days. You can also just reply to this email with an update and our team will see it.",
          ],
          cta: { label: "Update my status", url: link },
        }, 0, true, office());
        if (c.owner.sms_consent && c.owner.phone)
          await sendSms({ to: c.owner.phone, fileId: c.fileId, kind: "checkin",
            body: `Real Estate Connection: quick check-in on your ${c.goal.toLowerCase()}. Tap to update or snooze 90 days: ${link} Reply STOP to opt out.` });
        break;
      }

      case "search_link": {
        const rentF = c.journeyKey === "rent";
        await toClient(c, kind, `Your ${rentF ? "rental" : "home"} search is ready (${c.number})`, {
          preheader: `Your saved ${rentF ? "rental" : "home"} search from the MLS.`, eyebrow: "Your search",
          headline: `Your ${rentF ? "rental" : "home"} search is ready.`, greeting,
          paragraphs: [`${extra.author ? `${extra.author} set up` : "Your team set up"} a live search straight from the MLS. It updates on its own as new ${rentF ? "rentals" : "homes"} hit the market, so save this email and come back whenever you like.`,
            "See something you love? Message us in your portal and we'll set up the tour."],
          cta: { label: `See ${rentF ? "rentals" : "homes"} now`, url: extra.body ?? fileUrl(c) },
          facts: [["Your portal", fileUrl(c)]],
        }, 0, false, office());
        break;
      }

      case "renewal_reminder": {
        const day = offerDay(extra.title ?? null);
        const { data: lt } = await supabaseAdmin().from("lease_terms").select("monthly_rent").eq("file_id", c.fileId).maybeSingle();
        const facts: [string, string][] = [["Renewal date", day], ["Days away", extra.progress ?? ""], ...(lt?.monthly_rent != null ? [["Current rent", usd(Number(lt.monthly_rent))] as [string, string]] : []), ["File", c.number]];
        await toClient(c, kind, `Your lease renewal is coming up (${c.number})`, {
          preheader: `Your tenant's lease renews on ${day}.`, eyebrow: "Lease renewal", headline: "Your lease renewal is about 60 days away.",
          greeting, paragraphs: [`Your tenant's lease is set to renew on ${day}. This is a good time to decide whether to renew, adjust the rent, or re-list the property.`, "Reply to this email or message your team in the portal and we'll walk you through the options."],
          facts, cta: { label: "Open your file", url: fileUrl(c) },
        }, 0, true, office());
        await toTeam(c, kind, `Lease renewal in ${extra.progress} days: ${c.number} (${who})`, {
          preheader: `${c.number} renews on ${day}.`, eyebrow: "Lease renewal", headline: `${c.number} renews in ${extra.progress} days`,
          paragraphs: ["The owner has been sent a reminder. Reach out about renewing, a rent change or re-listing."],
          facts: [["Owner", who], ...facts],
        });
        break;
      }

      case "checkin_reply":
        await toTeam(c, kind, `${who} checked in: ${extra.title ?? "update"} (${c.number})`, {
          preheader: extra.title ?? "Client check-in", eyebrow: "Client check-in", headline: `${who} sent a status update`,
          paragraphs: [extra.title ?? ""], ...(extra.body ? { quote: preview(extra.body) } : {}),
          facts: [["Client", who], ["Goal", c.goal], ["File", c.number]], cta: { label: "Open the file", url: adminUrl(c) },
        });
        break;

      case "tour_invite": {
        const agent = await agentName(c.fileId);
        const rental = c.journeyKey === "rent";
        await toClient(c, kind, `Ready to tour? Block your day (up to 10 ${rental ? "rentals" : "homes"})`, {
          preheader: "Pick a day that works. We'll line up the homes.",
          eyebrow: "Home tours",
          headline: `Ready to see ${rental ? "rentals" : "homes"} in person?`,
          greeting,
          paragraphs: [
            `Now is a great time to tour. Pick a block over the next 14 days and ${agent ? agent : "your agent"} will line up the ${rental ? "rentals" : "homes"}.`,
            `We can see up to 10 ${rental ? "rentals" : "homes"} in a single day, listed by any agent. One team, every listing.`,
          ],
          cta: { label: "Click here to schedule a block", url: `${site()}/tours/${signTour(c.fileId)}` },
          ...(c.searchLink ? { searchLinkLabel: rental ? "Rentals to tour" : "Homes to tour" } : {}),
        }, 0, true, office());
        break;
      }

      case "tour_requested":
        await toClient(c, kind, `Your tour request is in (${c.number})`, {
          preheader: "Your agent will reach out to set the actual tours.",
          eyebrow: "Request received",
          headline: "Got it. We're lining up your tours.",
          greeting,
          paragraphs: ["Your agent will reach out to set the actual tour times. Blocks depend on which homes are available to show and on your agent's calendar, so we may suggest a nearby time."],
          list: { title: "Your blocks", items: names },
          ...(extra.body ? { quote: preview(extra.body) } : {}),
          cta: { label: "See or change my blocks", url: `${site()}/tours/${signTour(c.fileId)}` },
        });
        await toTeam(c, kind, `Tour blocks requested: ${who} (${c.number})`, {
          preheader: `${who} asked for ${names.length} tour block${plural ? "s" : ""}.`, eyebrow: "Tour request",
          headline: `${who} wants to tour homes`,
          paragraphs: ["Subject to the homes being available and your calendar. Confirm in the file, or message the client with another time."],
          list: { title: "Blocks asked for", items: names }, ...(extra.body ? { quote: preview(extra.body) } : {}),
          facts: [["Client", who], ["Email", c.owner.email], ["File", c.number]],
          cta: { label: "Review and confirm", url: adminUrl(c) + "#tours" },
        });
        break;

      case "tour_update": {
        const ok = extra.stage === "confirmed";
        await toClient(c, kind, ok ? `Your home tour is confirmed (${c.number})` : `About your tour request (${c.number})`, ok ? {
          preheader: names[0] ?? "Your tour is set.", eyebrow: "Tour confirmed", headline: "You're on the calendar.", greeting,
          paragraphs: ["Your agent confirmed this time and will send the list of homes ahead of it."],
          list: { title: "Confirmed", items: names }, cta: { label: "Open my file", url: fileUrl(c) },
        } : {
          preheader: "That time didn't work. Pick another.", eyebrow: "Tour request", headline: "Let's find a better time.", greeting,
          paragraphs: ["We couldn't make that block work with the homes and calendars involved. Please pick another, or reply to this email and we'll find one together."],
          list: { title: "Not available", items: names },
          cta: { label: "Pick another block", url: `${site()}/tours/${signTour(c.fileId)}` },
        });
        break;
      }

      case "note_added":
        await toTeam(c, kind, `Note added to ${c.number} (${who})`, {
          preheader: preview(extra.body ?? ""), eyebrow: "Internal note", headline: `${extra.author ?? "A team member"} added a note`,
          quote: preview(extra.body ?? ""), facts: [["Client", who], ["Goal", c.goal], ["File", c.number]],
          cta: { label: "Open the file", url: adminUrl(c) },
        });
        break;

      case "file_updated":
        await toTeam(c, kind, `File updated: ${who} (${c.number})`, {
          preheader: `${who} saved ${extra.step ?? "their profile"}.`, eyebrow: "File updated",
          headline: `${who} updated their ${c.goal.toLowerCase()} file`,
          facts: [["Client", who], ["Email", c.owner.email], ["Goal", c.goal], ["Progress", extra.progress ?? ""], ["Saved", extra.step ?? ""], ["File", c.number]],
        }, 10);
        break;

      case "appointment_confirmed":
        await toTeam(c, kind, `${who} confirmed: ${extra.title} (${c.number})`, {
          preheader: `${who} confirmed ${extra.title}.`, eyebrow: "Confirmed", headline: `${who} confirmed`,
          facts: [["Appointment", extra.title ?? ""], ["File", c.number]],
        });
        break;
    }
  } catch (e) {
    console.error("notify error", kind, e);
  }
}

/** First sign-in of a new client: welcome them and tell the office. */
export async function notifyNewSignup(p: { id: string; email: string; first_name?: string | null; goals?: string[]; agent?: { first_name: string; last_name: string | null; email: string } | null }) {
  try {
    const w = renderEmail({
      preheader: "Your account is ready. Here's how to get started.",
      eyebrow: "Welcome",
      headline: "Let's get you home.",
      sub: "Buying, selling, renting or financing, it all lives here now.",
      greeting: `Hi ${hi(p.first_name)},`,
      paragraphs: [p.agent
        ? `Your My.REC.Homes account is ready, and ${[p.agent.first_name, p.agent.last_name].filter(Boolean).join(" ")} will be your agent. This is where you'll set your goals, share documents securely, and see every step as it happens.`
        : "Your My.REC.Homes account is ready. This is where you'll set your goals, work side by side with an expert agent, share documents securely, and see every step as it happens."],
      stepsTitle: "Three steps to get moving",
      steps: ["Pick your goal below: buy, sell, rent, or finance.", "Answer a few questions. It takes about five minutes.", "We match you with an agent and your file comes to life."],
      cta: { label: "Start my journey", url: `${site()}/portal` },
      services: true,
    });
    await deliver("welcome", null, { to: p.email, subject: "Welcome to My.REC.Homes", text: w.text, html: w.html });

    const a = renderEmail({
      audience: "team", preheader: `${p.email} created an account.`, eyebrow: "New signup", headline: "A new client just signed up",
      facts: [["Email", p.email], ...(p.agent ? [["Came from", `${[p.agent.first_name, p.agent.last_name].filter(Boolean).join(" ")}'s page`] as [string, string]] : []), ...(p.goals?.length ? [["Interested in", p.goals.join(", ")] as [string, string]] : [])], cta: { label: "Open the admin", url: `${site()}/admin` },
    });
    await deliver("signup_alert", null, { to: office(), subject: `New signup: ${p.email}`, text: a.text, html: a.html });
    if (p.agent?.email && p.agent.email.toLowerCase() !== office()) {
      const g = renderEmail({
        audience: "team", preheader: `${p.email} signed up through your page.`, eyebrow: "New client", headline: "Someone signed up through your page",
        facts: [["Email", p.email], ...(p.goals?.length ? [["Interested in", p.goals.join(", ")] as [string, string]] : [])], cta: { label: "Open my files", url: `${site()}/admin` },
      });
      await deliver("agent_lead", null, { to: p.agent.email.toLowerCase(), subject: `New client from your page: ${p.email}`, text: g.text, html: g.html });
    }
  } catch (e) {
    console.error("signup notify error", e);
  }
}
