import { supabaseAdmin } from "@/lib/supabase/server";

type Actor = "client" | "professional" | "ai" | "system";

/**
 * The event spine. Append only — nothing updates or deletes a row here.
 * Written with the service-role key so a browser cannot forge an audit trail.
 * `crm_synced_at` stays null until the Zoho worker pushes the row.
 */
export async function logEvent(args: {
  fileId?: string | null;
  profileId?: string | null;
  actor: Actor;
  type: string;
  payload?: Record<string, unknown>;
}) {
  const { error } = await supabaseAdmin().from("events").insert({
    file_id: args.fileId ?? null,
    profile_id: args.profileId ?? null,
    actor_kind: args.actor,
    type: args.type,
    payload: args.payload ?? {},
  });
  if (error) console.error("event write failed", args.type, error.message);
}
