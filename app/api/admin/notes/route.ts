import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";

/** Internal notes. Staff only — RLS on `notes` keeps these away from clients entirely. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { fileId, body, pinned } = await req.json();
  if (!body?.trim()) return NextResponse.json({ error: "Empty note" }, { status: 400 });

  const { error } = await supabase
    .from("notes").insert({ file_id: fileId, author_id: user.id, body, pinned: !!pinned });
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });

  await logEvent({ fileId, profileId: user.id, actor: "professional", type: "note.added" });
  return NextResponse.json({ ok: true });
}
