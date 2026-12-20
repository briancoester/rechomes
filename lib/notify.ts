import { supabaseAdmin } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { journey } from "@/lib/framework";

/**
 * Email notifications. Every function here swallows its own errors: a failed email must never
 * break the action that caused it. Each send is written to email_log (also how throttling works).
 * Office copies go to OFFICE_EMAIL plus whoever is assigned to the file.
 */

const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
const office = () => (process.env.OFFICE_EMAIL || "realestate@rec.homes").toLowerCase();
const SIGN = "\n\nReal Estate Connection\nEqual Housing Opportunity";

type Mail = { to: string; subject: string; text: string };
type Ctx = {
  fileId: string; number: string; journeyKey: string; goal: string;
  owner: { id: string; first_name: string | null; last_name: string | null; email: string; notify_email: boolean };
  team: string[];
};

const hi = (n?: string | null) => (n && n !== "Friend" ? n : "there");
const nameOf = (o: Ctx["owner"]) => [o.first_name, o.last_name].filter((x) => x && x !== "Friend").join(" ") || o.email;
const preview = (s: string) => (s.length > 300 ? s.slice(0, 300) + "…" : s);

async function deliver(kind: string, fileId: string | null, m: Mail, throttleMinutes = 0) {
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
    });
  } catch (e) {
    console.error("notify failed", kind, e);
  }
}

async function load(fileId: string): Promise<Ctx | null> {
  const db = supabaseAdmin();
  const { data: f } = await db.from("files").select("id, file_number, journey, owner_id").eq("id", fileId).single();
  if (!f) return null;
  const { data: owner } = await db.from("profiles")
    .select("id, first_name, last_name, email, notify_email").eq("id", f.owner_id).single();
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
    owner: owner as Ctx["owner"], team,
  };
}

const fileUrl = (c: Ctx) => `${site()}/file/${c.fileId}`;
const adminUrl = (c: Ctx) => `${site()}/admin/file/${c.fileId}`;

const toClient = (c: Ctx, kind: string, subject: string, text: string, throttle = 0, optional = false) =>
  optional && !c.owner.notify_email
    ? Promise.resolve()
    : deliver(kind, c.fileId, { to: c.owner.email, subject, text: text + SIGN }, throttle);

const toTeam = (c: Ctx, kind: string, subject: string, text: string, throttle = 0) =>
  Promise.all(c.team.map((to) => deliver(kind, c.fileId, { to, subject, text: text + "\n\nOpen the file: " + adminUrl(c) }, throttle)));

export type Kind =
  | "file_opened" | "intake_complete" | "document_uploaded_by_client" | "document_uploaded_by_team"
  | "client_message" | "team_message" | "stage_changed" | "appointment_confirmed";

export async function notify(kind: Kind, fileId: string, extra: { body?: string; names?: string[]; stage?: string; title?: string } = {}) {
  try {
    const c = await load(fileId);
    if (!c) return;
    const who = nameOf(c.owner);

    switch (kind) {
      case "file_opened":
        await toClient(c, kind, `Your file ${c.number} is open`,
`Hi ${hi(c.owner.first_name)},

Thanks for getting started. Your file for ${c.goal} is open as ${c.number}. An agent is being assigned and will be in touch.

You can pick up where you left off, message your team, and upload documents any time:
${fileUrl(c)}`);
        await toTeam(c, kind, `New file ${c.number}: ${who} (${c.goal})`,
`${who} (${c.owner.email}) opened a new ${c.goal} file, ${c.number}.`);
        break;

      case "intake_complete":
        await toClient(c, kind, `Thanks, your profile is complete (${c.number})`,
`Hi ${hi(c.owner.first_name)},

We have everything we need to get started on ${c.goal}. Your agent will review your information and follow up with next steps.

Your file: ${fileUrl(c)}`);
        await toTeam(c, kind, `Intake complete: ${who} (${c.number})`,
`${who} finished the ${c.goal} intake for ${c.number}. Ready for review and follow-up.`);
        break;

      case "document_uploaded_by_client": {
        const list = (extra.names ?? []).map((n) => `  - ${n}`).join("\n");
        await toClient(c, kind, `We received your document${(extra.names?.length ?? 0) > 1 ? "s" : ""} (${c.number})`,
`Hi ${hi(c.owner.first_name)},

We received:
${list}

They're stored securely in your file: ${fileUrl(c)}`, 10);
        await toTeam(c, kind, `Document uploaded by ${who} (${c.number})`,
`${who} uploaded to ${c.number}:\n${list}`, 10);
        break;
      }

      case "document_uploaded_by_team": {
        const list = (extra.names ?? []).map((n) => `  - ${n}`).join("\n");
        await toClient(c, kind, `A new document was added to your file (${c.number})`,
`Hi ${hi(c.owner.first_name)},

Your team added to your file:
${list}

View it here: ${fileUrl(c)}`, 10, true);
        break;
      }

      case "client_message":
        await toTeam(c, kind, `New message from ${who} (${c.number})`,
`${who} wrote:\n\n"${preview(extra.body ?? "")}"`, 15);
        break;

      case "team_message":
        await toClient(c, kind, `New message about your file ${c.number}`,
`Hi ${hi(c.owner.first_name)},

You have a new message from your team:

"${preview(extra.body ?? "")}"

Reply here: ${fileUrl(c)}`, 15, true);
        break;

      case "stage_changed":
        await toClient(c, kind, `Update on your file ${c.number}: ${extra.stage}`,
`Hi ${hi(c.owner.first_name)},

Your ${c.goal} file moved to: ${extra.stage}.

See what's next: ${fileUrl(c)}`, 0, true);
        break;

      case "appointment_confirmed":
        await toTeam(c, kind, `${who} confirmed: ${extra.title} (${c.number})`,
`${who} confirmed the appointment "${extra.title}".`);
        break;
    }
  } catch (e) {
    console.error("notify error", kind, e);
  }
}

/** First sign-in of a new client: welcome them and tell the office. */
export async function notifyNewSignup(p: { id: string; email: string; first_name?: string | null }) {
  try {
    await deliver("welcome", null, {
      to: p.email, subject: "Welcome to My.REC.Homes",
      text:
`Hi ${hi(p.first_name)},

Welcome to My.REC.Homes. Your account is ready. This is where you'll set your real estate goals, work with your agent, share documents, and track every step in one place.

Pick up where you left off: ${site()}/portal${SIGN}`,
    });
    await deliver("signup_alert", null, {
      to: office(), subject: `New signup: ${p.email}`,
      text: `${p.email} just created a My.REC.Homes account.\n\nFiles: ${site()}/admin`,
    });
  } catch (e) {
    console.error("signup notify error", e);
  }
}
