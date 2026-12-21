import { supabaseAdmin } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { logEvent } from "@/lib/events";
import { todayET } from "@/lib/tourText";
import { LAST_REMINDER_STAGE, TOUR_JOURNEYS } from "@/lib/tourStages";
export { signTour, verifyTour } from "@/lib/tourToken";
export * from "@/lib/tourText";

const DAY = 86_400_000;
export const TOUR_EVERY_DAYS = 14;
export const FIRST_INVITE_AFTER_DAYS = 3;
export const LAST_TOUR_STAGE = LAST_REMINDER_STAGE;   // reminders continue until under contract (or approved, for rentals)

/**
 * Every active buyer or renter file still before the offer stage gets a tour invitation every 14 days (the first one a few days
 * after the file opens). Snoozed, lost and finished files are skipped, and they start again when a snooze ends. Each
 * file is claimed before it is emailed, so running twice never sends twice.
 */
export async function tourInvitesDue(): Promise<number> {
  const db = supabaseAdmin();
  const now = Date.now();
  const stale = new Date(now - (TOUR_EVERY_DAYS * DAY - 4 * 3600_000)).toISOString();   // a little early so the daily run never drifts to 15 days
  const young = new Date(now - FIRST_INVITE_AFTER_DAYS * DAY).toISOString();
  const { data: rows } = await db.from("files").select("id, created_at, tour_invited_at")
    .in("journey", [...TOUR_JOURNEYS]).eq("status", "active").lte("stage_index", LAST_TOUR_STAGE)
    .or(`tour_invited_at.is.null,tour_invited_at.lte.${stale}`).limit(300);
  let n = 0;
  for (const f of rows ?? []) {
    if (!f.tour_invited_at && f.created_at > young) continue;
    // Nothing to ask for when they already have a block coming up.
    const { count } = await db.from("tour_blocks").select("id", { count: "exact", head: true })
      .eq("file_id", f.id).in("status", ["requested", "confirmed"]).gte("day", todayET());
    if (count) continue;
    const claim = db.from("files").update({ tour_invited_at: new Date().toISOString() }).eq("id", f.id).eq("status", "active");
    const { data: claimed } = await (f.tour_invited_at ? claim.eq("tour_invited_at", f.tour_invited_at) : claim.is("tour_invited_at", null)).select("id");
    if (!claimed?.length) continue;
    await logEvent({ fileId: f.id, actor: "system", type: "file.tour_invite_sent" });
    await notify("tour_invite", f.id);
    n++;
  }
  return n;
}
