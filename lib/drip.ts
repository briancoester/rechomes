import { supabaseAdmin } from "@/lib/supabase/server";
import { deliver, site, hi, office } from "@/lib/notify";
import { renderEmail } from "@/lib/emailTemplate";
import { logEvent } from "@/lib/events";
import { signUnsub } from "@/lib/dripToken";
import { signTour } from "@/lib/tourToken";
import { DRIP, DRIP_DAYS, type DripEmail } from "@/lib/dripContent";
import { photoUrl, phoneDisplay } from "@/lib/agent";

const DAY = 86_400_000;
const GAPS = DRIP_DAYS.map((d, i) => (i === 0 ? 0 : d - DRIP_DAYS[i - 1]));   // days to wait after the previous email

export const dripReady = () => process.env.DRIP_ENABLED === "on" && !!process.env.MAILING_ADDRESS;

type Person = { first_name?: string | null; last_name?: string | null; title?: string | null; tagline?: string | null; public_phone?: string | null;
  public_email?: string | null; email?: string | null; photo_path?: string | null; slug?: string | null; public_profile?: boolean | null; role?: string | null };

const fill = (t: string, v: { first: string; agent: string }) => t.replaceAll("{first}", v.first).replaceAll("{agent}", v.agent);

/** The professional who speaks for the series: the loan officer on finance files, otherwise the agent. */
export async function seriesVoice(fileId: string, journeyKey: string): Promise<Person | null> {
  const db = supabaseAdmin();
  const order = journeyKey === "finance" ? ["loan_officer", "agent"] : ["agent"];
  const { data } = await db.from("assignments")
    .select("role, profiles:professional_id (first_name, last_name, title, tagline, public_phone, public_email, email, photo_path, slug, public_profile, role, active)")
    .eq("file_id", fileId).is("released_at", null).in("role", order);
  for (const role of order) {
    const hit: any = (data ?? []).find((a: any) => a.role === role && a.profiles && a.profiles.active !== false);
    if (hit) return hit.profiles as Person;
  }
  return null;
}

/** Build one email (used for sending, the admin preview and test sends). */
export function buildDrip(args: { journeyKey: string; step: number; fileId: string; ownerId: string; first?: string | null; voice: Person | null; to?: string; searchLink?: string | null }) {
  const m: DripEmail = DRIP[args.journeyKey][args.step];
  const first = hi(args.first);
  const agentFirst = args.voice?.first_name && args.voice.first_name !== "Friend" ? args.voice.first_name : "your agent";
  const v = { first, agent: agentFirst };
  const name = args.voice ? [args.voice.first_name, args.voice.last_name].filter(Boolean).join(" ") : "";
  const profileUrl = args.voice?.public_profile && args.voice.slug ? `${site()}/agent/${args.voice.slug}` : null;
  const target: Record<string, string> = {
    file: `${site()}/file/${args.fileId}`, msg: `${site()}/file/${args.fileId}#messages`, docs: `${site()}/file/${args.fileId}#documents`,
    tour: `${site()}/tours/${signTour(args.fileId)}`, agent: profileUrl ?? `${site()}/file/${args.fileId}#team`,
  };
  const unsub = `${site()}/unsubscribe/${signUnsub(args.ownerId)}`;
  const { html, text } = renderEmail({
    preheader: fill(m.p, v), eyebrow: m.e, headline: fill(m.h, v), greeting: `Hi ${first},`,
    paragraphs: m.b.map((x) => fill(x, v)),
    list: m.l ? { title: m.l.t, items: m.l.i.map((x) => fill(x, v)) } : undefined,
    cta: { label: fill(m.c, v), url: target[m.to] },
    searchLink: ["buy", "rent"].includes(args.journeyKey) ? args.searchLink ?? null : null,
    agent: args.voice && name ? {
      name, title: args.voice.role === "loan_officer" ? "Loan officer" : "Real estate agent", tagline: args.voice.tagline,
      phone: args.voice.public_phone ? phoneDisplay(args.voice.public_phone) : null, email: args.voice.public_email || args.voice.email,
      photo: photoUrl(args.voice.photo_path), url: profileUrl,
    } : undefined,
    unsubscribeUrl: unsub,
    address: process.env.MAILING_ADDRESS ?? "Real Estate Connection",
    fineprint: "General information, not legal, tax or financial advice.",
  });
  return {
    subject: fill(m.s, v), text, html,
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    replyTo: args.voice?.public_email || args.voice?.email || office(),
  };
}

/**
 * Sends the next lesson to every active file that is due. Day 1 goes out the first morning after a file opens; each
 * later email waits the gap in DRIP_DAYS after the previous one (1, 3, 5, 7, 14, 21, 34, 55, 89, 144, 233, 377).
 * Paused while a file is snoozed, lost or won, and it picks up where it stopped, never sending a backlog.
 * One education email per person per day at most, and never on the heels of a tour invitation or check-in.
 */
export async function dripDue(): Promise<number> {
  if (!dripReady()) return 0;
  const db = supabaseAdmin();
  const now = Date.now();
  const { data: rows } = await db.from("files")
    .select("id, journey, owner_id, drip_step, drip_last_at, created_at, search_link, profiles:owner_id (first_name, email, notify_email, drip_opt_out)")
    .eq("status", "active").lt("drip_step", DRIP_DAYS.length).limit(500);
  const sentToday = new Set<string>();
  let n = 0;
  for (const f of (rows ?? []) as any[]) {
    const owner = f.profiles;
    if (!owner?.email || owner.notify_email === false || owner.drip_opt_out || !DRIP[f.journey]) continue;
    const step: number = f.drip_step;
    const last = f.drip_last_at ? new Date(f.drip_last_at).getTime() : new Date(f.created_at).getTime();
    const dueAt = step === 0 ? last : last + GAPS[step] * DAY - 4 * 3600_000;
    if (now < dueAt || sentToday.has(f.owner_id)) continue;
    const since = new Date(now - 20 * 3600_000).toISOString();
    const { count } = await db.from("email_log").select("id", { count: "exact", head: true })
      .eq("recipient", owner.email).like("kind", "drip_%").gte("created_at", since);
    const { count: busy } = await db.from("email_log").select("id", { count: "exact", head: true })
      .eq("recipient", owner.email).in("kind", ["tour_invite", "checkin"]).gte("created_at", since);
    if (count || busy) continue;
    const claim = db.from("files").update({ drip_step: step + 1, drip_last_at: new Date().toISOString() }).eq("id", f.id).eq("status", "active").eq("drip_step", step);
    const { data: claimed } = await claim.select("id");
    if (!claimed?.length) continue;
    const voice = await seriesVoice(f.id, f.journey);
    const mail = buildDrip({ journeyKey: f.journey, step, fileId: f.id, ownerId: f.owner_id, first: owner.first_name, voice, searchLink: f.search_link ?? null });
    await deliver(`drip_${f.journey}_${step + 1}`, f.id, { to: owner.email, ...mail });
    await logEvent({ fileId: f.id, actor: "system", type: "file.drip_sent", payload: { journey: f.journey, step: step + 1 } });
    sentToday.add(f.owner_id);
    n++;
  }
  return n;
}
export { DRIP, DRIP_DAYS };
