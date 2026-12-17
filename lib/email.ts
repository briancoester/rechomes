/**
 * Transactional email. Resend when RESEND_API_KEY is set; otherwise the message is logged
 * so local development works without an email provider.
 */
const FROM = process.env.EMAIL_FROM ?? "Real Estate Connection <team@my.rec.homes>";

export async function sendEmail(args: { to: string; subject: string; text: string; replyTo?: string }) {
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
      from: FROM, to: [args.to], subject: args.subject, text: args.text,
      reply_to: args.replyTo,
    }),
  });
  if (!res.ok) {
    console.error("email send failed", res.status, await res.text());
    return { sent: false as const };
  }
  return { sent: true as const };
}

export function inviteEmail(args: {
  firstName: string; fromName: string; url: string; journey?: string | null; note?: string | null;
}) {
  const what = args.journey
    ? { sell: "selling your home", buy: "buying a home", rent: "finding a rental",
        listing: "listing your rental", finance: "your financing" }[args.journey] ?? "your real estate goals"
    : "your real estate goals";
  return {
    subject: `${args.fromName} set up your My.REC.Homes account`,
    text:
`${args.firstName},

${args.fromName} at Real Estate Connection started a file for ${what} and set up your portal account.

Open it here:
${args.url}

Inside you can see where things stand, message your agent, upload documents, and keep everything for this transaction in one place. The link signs you in — no password to create.
${args.note ? `\n${args.fromName} added: ${args.note}\n` : ""}
If you weren't expecting this, you can ignore the email and nothing happens.

Real Estate Connection
Equal Housing Opportunity`,
  };
}

export function appointmentEmail(args: {
  firstName: string; title: string; when: string; location?: string | null;
  details?: string | null; url: string;
}) {
  return {
    subject: `Scheduled: ${args.title} — ${args.when}`,
    text:
`${args.firstName},

${args.title}
${args.when}${args.location ? `\n${args.location}` : ""}
${args.details ? `\n${args.details}\n` : ""}
Confirm or see the details in your portal:
${args.url}

Real Estate Connection`,
  };
}
