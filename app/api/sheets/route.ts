import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Save, update and delete Seller Net Sheets and Buyer Acquisition Sheets. Row-level security limits this to people on the file.
 * Every save is also written to calc_sheet_versions: a permanent, time-stamped record of who saved what and when.
 */
async function who() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  let name = "";
  if (user) {
    const { data: p } = await supabase.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle();
    name = [p?.first_name, p?.last_name].filter((x: string | undefined) => x && x !== "Friend").join(" ");
  }
  return { supabase, user, name };
}
const clean = (b: any) => {
  const name = String(b.name ?? "").trim().slice(0, 80) || "Estimate";
  const inputs = b.inputs && typeof b.inputs === "object" && !Array.isArray(b.inputs) ? b.inputs : null;
  if (!inputs || JSON.stringify(inputs).length > 30_000) return null;
  const summary = b.summary && typeof b.summary === "object" ? b.summary : {};
  const note = String(b.note ?? "").trim().slice(0, 300) || null;
  return { name, inputs, summary, note };
};

/** Add the next version row. Skips it when nothing changed and no note was added, so the log shows real changes. */
async function logVersion(supabase: any, userId: string, userName: string, sheet: { id: string; file_id: string; kind: string }, c: NonNullable<ReturnType<typeof clean>>) {
  const { data: last } = await supabase.from("calc_sheet_versions").select("version_no, name, inputs").eq("sheet_id", sheet.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
  if (last && !c.note && last.name === c.name && JSON.stringify(last.inputs) === JSON.stringify(c.inputs)) return { version: last.version_no, logged: false };
  const version_no = (last?.version_no ?? 0) + 1;
  const { error } = await supabase.from("calc_sheet_versions").insert({
    sheet_id: sheet.id, file_id: sheet.file_id, kind: sheet.kind, version_no, name: c.name, inputs: c.inputs, summary: c.summary,
    note: c.note, saved_by: userId, saved_by_name: userName || null,
  });
  return { version: version_no, logged: !error };
}

export async function POST(req: Request) {
  const { supabase, user, name } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const c = clean(b); const kind = b.kind === "seller" ? "seller" : b.kind === "buyer" ? "buyer" : null;
  if (!c || !kind) return NextResponse.json({ error: "That sheet is missing something." }, { status: 400 });
  const { data: file } = await supabase.from("files").select("id").eq("id", String(b.fileId ?? "")).maybeSingle();
  if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const { data, error } = await supabase.from("calc_sheets")
    .insert({ file_id: file.id, kind, name: c.name, inputs: c.inputs, summary: c.summary, created_by: user.id, updated_by: user.id }).select("id, name, file_id, kind").single();
  if (error || !data) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  const v = await logVersion(supabase, user.id, name, data, c);
  return NextResponse.json({ id: data.id, name: data.name, version: v.version });
}

export async function PATCH(req: Request) {
  const { supabase, user, name } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const c = clean(b);
  if (!c || !b.id) return NextResponse.json({ error: "That sheet is missing something." }, { status: 400 });
  const { data, error } = await supabase.from("calc_sheets")
    .update({ name: c.name, inputs: c.inputs, summary: c.summary, updated_by: user.id, updated_at: new Date().toISOString() })
    .eq("id", String(b.id)).is("deleted_at", null).select("id, name, file_id, kind").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  const v = await logVersion(supabase, user.id, name, data, c);
  return NextResponse.json({ id: data.id, name: data.name, version: v.version, unchanged: !v.logged });
}

/** Deleting hides the sheet. Its saved history stays on the file. */
export async function DELETE(req: Request) {
  const { supabase, user } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const { error } = await supabase.from("calc_sheets").update({ deleted_at: new Date().toISOString(), updated_by: user.id }).eq("id", id);
  if (error) return NextResponse.json({ error: "That didn't delete." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
