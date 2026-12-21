import { supabaseAdmin } from "@/lib/supabase/server";

/** First and last name for each author id, for labelling messages and notes. Looked up server-side, names only. */
export async function authorNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const uniq = Array.from(new Set(ids.filter(Boolean) as string[]));
  const out = new Map<string, string>();
  if (!uniq.length) return out;
  const { data } = await supabaseAdmin().from("profiles").select("id, first_name, last_name").in("id", uniq);
  for (const p of data ?? []) out.set(p.id, [p.first_name, p.last_name].filter((x: string | null) => x && x !== "Friend").join(" "));
  return out;
}
