import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

/** Sends documents already stored on a file to the client: email, plus a text if they agreed to texts. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, first_name, last_name").eq("id", user.id).single();
  if (!me || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return NextResponse.json({ error: "Staff only" }, { status: 403 });

  const { fileId, docIds, message } = await req.json();
  if (!fileId || !Array.isArray(docIds) || !docIds.length)
    return NextResponse.json({ error: "Choose at least one document to send." }, { status: 400 });

  // RLS: only files this person can see, and only documents that belong to that file.
  const { data: file } = await supabase.from("files").select("id").eq("id", fileId).maybeSingle();
  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const { data: docs } = await supabase.from("documents").select("id, name, folder")
    .eq("file_id", fileId).in("id", docIds.slice(0, 25)).is("deleted_at", null);
  if (!docs?.length) return NextResponse.json({ error: "Those documents weren't found." }, { status: 404 });

  const names = docs.map((d: any) => (d.folder && !d.name.toLowerCase().includes(d.folder.toLowerCase()) ? `${d.folder}: ${d.name}` : d.name));
  const note = String(message ?? "").trim().slice(0, 800);
  const by = [me.first_name, me.last_name].filter(Boolean).join(" ") || "Your team";

  await supabaseAdmin().from("messages").insert({
    file_id: fileId, author_kind: "professional", author_id: user.id,
    body: `${by} sent you: ${names.join(", ")}. You'll find ${docs.length > 1 ? "them" : "it"} in Documents below.${note ? `\n\n${note}` : ""}`,
  });
  await logEvent({ fileId, profileId: user.id, actor: "professional", type: "documents.delivered", payload: { count: docs.length, folders: Array.from(new Set(docs.map((d: any) => d.folder))) } });
  await notify("docs_delivered", fileId, { names, body: note });
  return NextResponse.json({ ok: true, count: docs.length });
}
