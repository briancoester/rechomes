import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { applyCheckin, resumeByClient, snoozeByClient, verifyCheckin } from "@/lib/checkin";

/**
 * Client check-in actions. Allowed with a signed link from the email (token) or a signed-in owner of the file.
 * The link can only confirm, update, snooze or resume that one file.
 */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  let fileId: string | null = null;
  if (b.token) fileId = verifyCheckin(String(b.token));
  else {
    const supabase = supabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    if (user && b.fileId) {
      const { data: f } = await supabase.from("files").select("id").eq("id", b.fileId).eq("owner_id", user.id).maybeSingle();
      fileId = f?.id ?? null;
    }
  }
  if (!fileId) return NextResponse.json({ error: "This link has expired. Sign in to update your file." }, { status: 401 });

  const { data: file } = await supabaseAdmin().from("files").select("status").eq("id", fileId).single();
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
  if (file.status === "lost") return NextResponse.json({ error: "This file is closed. Message us if plans change." }, { status: 409 });

  const action = String(b.action);
  if (action === "snooze") {
    const until = await snoozeByClient(fileId);
    return until ? NextResponse.json({ ok: true, until: until.toISOString() }) : NextResponse.json({ error: "This file is already paused." }, { status: 409 });
  }
  if (action === "resume") return NextResponse.json({ ok: await resumeByClient(fileId) });
  if (action === "ok" || action === "update") {
    if (file.status === "dormant") await resumeByClient(fileId);
    const ok = await applyCheckin(fileId, action === "ok" ? "on_track" : String(b.status), String(b.note ?? ""));
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Choose how things stand." }, { status: 400 });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
