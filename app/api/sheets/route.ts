import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Save, update and delete Seller Net Sheets and Buyer Acquisition Sheets. Row-level security limits this to people on the file. */
async function who() {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}
const clean = (b: any) => {
  const name = String(b.name ?? "").trim().slice(0, 80) || "Estimate";
  const inputs = b.inputs && typeof b.inputs === "object" && !Array.isArray(b.inputs) ? b.inputs : null;
  if (!inputs || JSON.stringify(inputs).length > 30_000) return null;
  const summary = b.summary && typeof b.summary === "object" ? b.summary : {};
  return { name, inputs, summary };
};

export async function POST(req: Request) {
  const { supabase, user } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const c = clean(b); const kind = b.kind === "seller" ? "seller" : b.kind === "buyer" ? "buyer" : null;
  if (!c || !kind) return NextResponse.json({ error: "That sheet is missing something." }, { status: 400 });
  const { data: file } = await supabase.from("files").select("id").eq("id", String(b.fileId ?? "")).maybeSingle();
  if (!file) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const { data, error } = await supabase.from("calc_sheets")
    .insert({ file_id: file.id, kind, ...c, created_by: user.id, updated_by: user.id }).select("id, name").single();
  if (error || !data) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const { supabase, user } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const c = clean(b);
  if (!c || !b.id) return NextResponse.json({ error: "That sheet is missing something." }, { status: 400 });
  const { data, error } = await supabase.from("calc_sheets")
    .update({ ...c, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", String(b.id)).select("id, name").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(req: Request) {
  const { supabase, user } = await who();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const { error } = await supabase.from("calc_sheets").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "That didn't delete." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
