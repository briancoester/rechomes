import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyUnsub } from "@/lib/dripToken";

/** One-click unsubscribe from the education emails. Works from the page button and from the mail app's own Unsubscribe. */
async function handle(token: string, back: boolean) {
  const id = verifyUnsub(token);
  if (!id) return NextResponse.json({ error: "This link has expired." }, { status: 400 });
  await supabaseAdmin().from("profiles").update({ drip_opt_out: !back }).eq("id", id);
  return NextResponse.json({ ok: true });
}
export async function POST(req: Request) {
  const url = new URL(req.url);
  let token = url.searchParams.get("t") ?? "";
  let back = false;
  try { const j = await req.clone().json(); token = j.token ?? token; back = !!j.resubscribe; } catch { /* mail apps post a form body */ }
  return handle(token, back);
}
