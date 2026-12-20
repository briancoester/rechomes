import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

const STAFF = ["staff", "admin", "agent", "loan_officer"];

/** Called after documents upload. Sends the receipt to the client and the alert to the team. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { fileId, names } = await req.json();
  if (!fileId || !Array.isArray(names) || !names.length)
    return NextResponse.json({ error: "Nothing to report" }, { status: 400 });

  // RLS: only someone who can see this file gets past here.
  const { data: file } = await supabase.from("files").select("id, owner_id").eq("id", fileId).maybeSingle();
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const clean = names.slice(0, 20).map((n: unknown) => String(n).slice(0, 120));
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const byTeam = !!me && STAFF.includes(me.role) && file.owner_id !== user.id;

  await logEvent({ fileId, profileId: user.id, actor: byTeam ? "professional" : "client",
    type: "document.uploaded", payload: { count: clean.length } });
  await notify(byTeam ? "document_uploaded_by_team" : "document_uploaded_by_client", fileId, { names: clean });
  return NextResponse.json({ ok: true });
}
