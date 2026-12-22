import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

export const RENEWAL_DAYS = 60;
const DAY = 86_400_000;
const todayET = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
export const daysUntil = (iso: string) => Math.round((new Date(iso + "T12:00:00Z").getTime() - new Date(todayET() + "T12:00:00Z").getTime()) / DAY);

/**
 * Rental-property files, including occupied (closed) ones: 60 days before a lease's renewal date, remind the owner and the team.
 * Each renewal date is claimed before it is emailed (renewal_reminded_for), so a second run, or two at once,
 * never sends twice. Changing the renewal date later re-arms it.
 */
export async function renewalsDue(): Promise<number> {
  const db = supabaseAdmin();
  const t = todayET();
  const limit = new Date(new Date(t + "T12:00:00Z").getTime() + RENEWAL_DAYS * DAY).toISOString().slice(0, 10);
  const { data: due } = await db.from("lease_terms").select("file_id, renewal_date, renewal_reminded_for")
    .not("renewal_date", "is", null).gte("renewal_date", t).lte("renewal_date", limit).limit(200);
  let n = 0;
  for (const l of due ?? []) {
    if (l.renewal_reminded_for === l.renewal_date) continue;
    const { data: f } = await db.from("files").select("id, owner_id, status").eq("id", l.file_id).single();
    if (!f || !["active", "won"].includes(f.status)) continue;   // an occupied rental is closed (won) but still renews
    const { data: claimed } = await db.from("lease_terms").update({ renewal_reminded_for: l.renewal_date })
      .eq("file_id", l.file_id).eq("renewal_date", l.renewal_date).or(`renewal_reminded_for.is.null,renewal_reminded_for.neq.${l.renewal_date}`).select("file_id");
    if (!claimed?.length) continue;
    const days = daysUntil(l.renewal_date!);
    await db.from("messages").insert({ file_id: l.file_id, author_kind: "professional", body: `Reminder: the lease renewal date is ${l.renewal_date} (${days} days away). We'll be in touch about renewing or re-listing.` });
    await logEvent({ fileId: l.file_id, actor: "system", type: "lease.renewal_reminder", payload: { renewal: l.renewal_date, days } });
    await notify("renewal_reminder", l.file_id, { title: l.renewal_date!, progress: String(days) });
    n++;
  }
  return n;
}
