import { assignCoordinator } from "@/lib/coordinator";
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { isJourney, journey, FRAMEWORK_VERSION } from "@/lib/framework";

/** Staff opens another file for a client who already has an account. One profile, many files. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!me || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const b = await req.json();
  const j = String(b.journey ?? "");
  if (!isJourney(j)) return NextResponse.json({ error: "Pick a journey." }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: client } = await admin.from("profiles").select("id, first_name, role").eq("id", b.clientId).single();
  if (!client || client.role !== "client") return NextResponse.json({ error: "Client not found." }, { status: 404 });

  // An agent may only add files to a client they already work with.
  if (!["staff", "admin"].includes(me.role)) {
    const { data: mine } = await supabase.from("files").select("id").eq("owner_id", client.id).limit(1);
    if (!mine?.length) return NextResponse.json({ error: "You can only add files for your own clients." }, { status: 403 });
  }

  const prefill: Record<string, string> = {};
  for (const k of ["street", "city", "state", "zip"]) if (b.prefill?.[k]) prefill[k] = String(b.prefill[k]).slice(0, 120);
  if (prefill.state) prefill.state = prefill.state.toUpperCase();

  const { data: file, error } = await admin.from("files")
    .insert({ owner_id: client.id, journey: j, journey_version: FRAMEWORK_VERSION, data: prefill, steps_done: 0, stage_index: 1 })
    .select("id, file_number").single();
  if (error || !file) return NextResponse.json({ error: error?.message ?? "Could not open the file." }, { status: 400 });

  const tasks = journey(j).tasks.map((label) => ({ file_id: file.id, label }));
  if (tasks.length) await admin.from("tasks").insert(tasks);

  if (b.assignToMe) {
    await admin.from("assignments").insert({ file_id: file.id, professional_id: user.id, role: "agent", is_primary: true });
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "assignment.created", payload: { via: "staff_add" } });
  }
  await assignCoordinator(file.id, { note: "A team member opened this file for the client." });
  await logEvent({ fileId: file.id, profileId: client.id, actor: "professional", type: "file.opened",
    payload: { journey: j, by: "staff", file_number: file.file_number } });

  if (b.emailClient) {
    await admin.from("messages").insert({
      file_id: file.id, author_kind: "professional", author_id: user.id,
      body: `Hi ${client.first_name} — I opened a new file for you, ${file.file_number}. Everything for it will live here.`,
    });
    await notify("file_opened", file.id);
  }
  return NextResponse.json({ ok: true, fileId: file.id, fileNumber: file.file_number, journey: j });
}
