import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

/**
 * Wakes every file whose snooze has run out: back to active, then one email to the client and one
 * to the office to re-engage. Safe to run any number of times: the update only claims rows that are
 * still dormant, so nobody is emailed twice.
 */
export async function reengageDueFiles(): Promise<number> {
  const db = supabaseAdmin();
  const { data: due } = await db.from("files").select("id")
    .eq("status", "dormant").not("snoozed_until", "is", null).lte("snoozed_until", new Date().toISOString());
  let n = 0;
  for (const row of due ?? []) {
    const { data: claimed } = await db.from("files")
      .update({ status: "active", reengaged_at: new Date().toISOString(), snoozed_until: null, next_checkin_at: new Date(Date.now() + 90 * 86_400_000).toISOString() })
      .eq("id", row.id).eq("status", "dormant").select("id");
    if (!claimed?.length) continue;
    await logEvent({ fileId: row.id, actor: "system", type: "file.snooze_ended" });
    await notify("snooze_ended", row.id);
    n++;
  }
  return n;
}
