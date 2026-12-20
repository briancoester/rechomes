import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { canEditProfile } from "@/lib/profileAuth";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const BUCKET = "agent-photos";

/** Upload (multipart: file, id?) or remove (DELETE ?id=) a headshot. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const auth = await canEditProfile(String(form?.get("id") ?? "") || null);
  if (auth.error) return auth.error;
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo first." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a JPG, PNG or WebP photo." }, { status: 400 });
  if (file.size > 4_000_000) return NextResponse.json({ error: "That photo is too large (4 MB max)." }, { status: 400 });

  const db = supabaseAdmin();
  const path = `${auth.id}/${Date.now()}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, cacheControl: "31536000" });
  if (error) return NextResponse.json({ error: "We couldn't upload that photo. Please try again." }, { status: 400 });
  const { data: old } = await db.from("profiles").select("photo_path").eq("id", auth.id!).single();
  await db.from("profiles").update({ photo_path: path }).eq("id", auth.id!);
  if (old?.photo_path) await db.storage.from(BUCKET).remove([old.photo_path]);
  return NextResponse.json({ ok: true, path });
}

export async function DELETE(req: Request) {
  const auth = await canEditProfile(new URL(req.url).searchParams.get("id"));
  if (auth.error) return auth.error;
  const db = supabaseAdmin();
  const { data: old } = await db.from("profiles").select("photo_path").eq("id", auth.id!).single();
  await db.from("profiles").update({ photo_path: null }).eq("id", auth.id!);
  if (old?.photo_path) await db.storage.from(BUCKET).remove([old.photo_path]);
  return NextResponse.json({ ok: true });
}
