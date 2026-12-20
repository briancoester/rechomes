import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

export const CHECKIN_DAYS = 90;
const DAY = 86_400_000;
export { signCheckin, verifyCheckin } from "@/lib/checkinToken";

import { CHECKIN_STATUS } from "@/lib/checkinStatus";
export { CHECKIN_STATUS };

const nextDate = () => new Date(Date.now() + CHECKIN_DAYS * DAY).toISOString();

/** The client says where things stand. Logged, shown in the thread, and the team is alerted. */
export async function applyCheckin(fileId: string, status: string, note: string) {
  const db = supabaseAdmin();
  const label = CHECKIN_STATUS[status];
  if (!label) return false;
  const { data: f } = await db.from("files").select("owner_id, status").eq("id", fileId).single();
  if (!f) return false;
  const clean = note.trim().slice(0, 1000);
  await db.from("files").update({
    last_checkin_at: new Date().toISOString(), last_checkin_status: status, last_checkin_note: clean || null,
    ...(f.status === "active" ? { next_checkin_at: nextDate() } : {}),
  }).eq("id", fileId);
  await db.from("messages").insert({ file_id: fileId, author_kind: "client", author_id: f.owner_id, body: `Check-in: ${label}.${clean ? ` ${clean}` : ""}` });
  await logEvent({ fileId, profileId: f.owner_id, actor: "client", type: "file.checkin", payload: { status, note: clean } });
  await notify("checkin_reply", fileId, { title: label, body: clean, step: status });
  return true;
}

export async function snoozeByClient(fileId: string) {
  const db = supabaseAdmin();
  const until = new Date(Date.now() + CHECKIN_DAYS * DAY);
  const { data: c } = await db.from("files").update({
    status: "dormant", snoozed_at: new Date().toISOString(), snoozed_until: until.toISOString(), reengaged_at: null,
  }).eq("id", fileId).eq("status", "active").select("id, owner_id");
  if (!c?.length) return null;
  await logEvent({ fileId, profileId: c[0].owner_id, actor: "client", type: "file.snoozed", payload: { until: until.toISOString(), by: "client" } });
  await notify("file_snoozed", fileId, { by: "the client", title: until.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) });
  return until;
}

export async function resumeByClient(fileId: string) {
  const db = supabaseAdmin();
  const { data: c } = await db.from("files").update({
    status: "active", snoozed_until: null, next_checkin_at: nextDate(),
  }).eq("id", fileId).eq("status", "dormant").select("id, owner_id");
  if (!c?.length) return false;
  await logEvent({ fileId, profileId: c[0].owner_id, actor: "client", type: "file.reopened", payload: { by: "client" } });
  return true;
}

/**
 * Every open file gets a check-in every 90 days. Each file is claimed before it is emailed (the claim moves
 * its next date forward), so running this twice, or two runs at once, never sends twice.
 */
export async function checkinDueFiles(): Promise<number> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { data: due } = await db.from("files").select("id").eq("status", "active").not("next_checkin_at", "is", null).lte("next_checkin_at", now).limit(200);
  let n = 0;
  for (const row of due ?? []) {
    const { data: claimed } = await db.from("files").update({ next_checkin_at: nextDate() })
      .eq("id", row.id).eq("status", "active").lte("next_checkin_at", now).select("id");
    if (!claimed?.length) continue;
    await logEvent({ fileId: row.id, actor: "system", type: "file.checkin_sent" });
    await notify("checkin", row.id);
    n++;
  }
  return n;
}
