import { renderEmail } from "@/lib/emailTemplate";

/**
 * Transactional email. Resend when RESEND_API_KEY is set; otherwise the message is logged
 * so local development works without an email provider.
 */
const FROM = process.env.EMAIL_FROM ?? "Real Estate Connection <team@my.rec.homes>";

/**
 * Copy of every outgoing email, so the office can see what clients receive. Set EMAIL_CC in Netlify to change the
 * address, or to "off" to stop. Skipped when the message is already going to that address.
 */
const ccFor = (to: string) => {
  const raw = (process.env.EMAIL_CC ?? process.env.OFFICE_EMAIL ?? "solutions@rec.homes").trim().toLowerCase();
  return !raw || raw === "off" || raw === to.toLowerCase() ? undefined : [raw];
};

export async function sendEmail(args: { to: string; subject: string; text: string; html?: string; replyTo?: string; headers?: Record<string, string> }) {
  if (!process.env.RESEND_API_KEY) {
    console.log("[email not sent — no RESEND_API_KEY]", args.to, args.subject, "\n", args.text);
    return { sent: false as const };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM, to: [args.to], subject: args.subject, text: args.text, html: args.html,
      reply_to: args.replyTo, cc: ccFor(args.to), headers: args.headers,
    }),
  });
  if (!res.ok) {
    console.error("email send failed", res.status, await res.text());
    return { sent: false as const };
  }
  let id: string | null = null;
  try { id = ((await res.json()) as any)?.id ?? null; } catch { /* the id is only for tracking */ }
  return { sent: true as const, id };
}

const GOALS: Record<string, string> = {
  sell: "selling your property", buy: "buying a home", rent: "finding a rental",
  listing: "listing your rental", finance: "your financing",
};

export function inviteEmail(args: {
  firstName: string; fromName: string; url: string; journey?: string | null; note?: string | null;
}) {
  const what = (args.journey && GOALS[args.journey]) || "your real estate goals";
  const { html, text } = renderEmail({
    preheader: `${args.fromName} set up your account and started your file.`,
    eyebrow: "Your file is ready",
    headline: `${args.firstName}, your next move starts here.`,
    sub: `${args.fromName} at Real Estate Connection started a file for ${what} and set up your portal.`,
    paragraphs: [
      "Everything for this transaction lives in one place: where things stand, messages with your agent, secure document uploads, and every appointment.",
      ...(args.note ? [`${args.fromName} added: "${args.note}"`] : []),
      "The button signs you in. There's no password to create.",
    ],
    stepsTitle: "Getting started takes about a minute",
    steps: ["Open your file with the button below.", "Review what we've filled in and add what's missing.", "Message your agent any time, day or night."],
    cta: { label: "Open my file", url: args.url },
    services: true,
  });
  return { subject: `${args.fromName} set up your My.REC.Homes account`, text, html };
}

export function appointmentEmail(args: {
  firstName: string; title: string; when: string; location?: string | null;
  details?: string | null; url: string;
}) {
  const { html, text } = renderEmail({
    preheader: `${args.title}: ${args.when}`,
    eyebrow: "On the calendar",
    headline: args.title,
    sub: args.when,
    greeting: `Hi ${args.firstName},`,
    paragraphs: [...(args.details ? [args.details] : []), "Please confirm so we know to expect you."],
    facts: [["When", args.when], ...(args.location ? [["Where", args.location] as [string, string]] : [])],
    cta: { label: "Confirm or see details", url: args.url },
  });
  return { subject: `Scheduled: ${args.title}, ${args.when}`, text, html };
}

export function staffInviteEmail(args: { firstName: string; fromName: string; role: string; url: string }) {
  const { html, text } = renderEmail({
    preheader: `${args.fromName} added you to the Real Estate Connection team.`,
    eyebrow: "Welcome to the team",
    headline: `${args.firstName}, you're on the team.`,
    sub: `${args.fromName} added you to My.REC.Homes as ${args.role}.`,
    paragraphs: [
      "Sign in with this email address. Each time, we'll email you a 6-digit code, so there's no password to remember.",
    ],
    cta: { label: "Team sign-in", url: args.url },
    audience: "team",
  });
  return { subject: `${args.fromName} added you to the My.REC.Homes team`, text, html };
}
