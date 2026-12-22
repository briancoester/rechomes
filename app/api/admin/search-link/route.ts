import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

/** Staff save the MLS-generated search link on a buy or rent file, and can share it with the client. */
export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role, active, first_name, last_name").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin", "agent"].includes(me.role)) return NextResponse.json({ error: "Only the team can change this." }, { status: 403 });

  const b = await req.json().catch(() => ({}));
  const { data: file } = await supabase.from("files").select("id, journey").eq("id", String(b.fileId ?? "")).maybeSingle();   // RLS: only files this person can see
  if (!file || !["buy", "rent"].includes(file.journey)) return NextResponse.json({ error: "Search links are for buy and rent files." }, { status: 404 });
  const db = supabaseAdmin();

  if (b.action === "remove") {
    await db.from("files").update({ search_link: null, search_link_shared_at: null }).eq("id", file.id);
    await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: "search_link.removed" });
    return NextResponse.json({ ok: true });
  }

  let url = "";
  try { const u = new URL(String(b.url ?? "").trim()); if (u.protocol !== "https:") throw 0; url = u.toString(); } catch { return NextResponse.json({ error: "Paste the full link, starting with https://" }, { status: 400 }); }
  if (url.length > 1000) return NextResponse.json({ error: "That link is too long." }, { status: 400 });

  const share = !!b.share;
  await db.from("files").update({ search_link: url, ...(share ? { search_link_shared_at: new Date().toISOString() } : {}) }).eq("id", file.id);
  await logEvent({ fileId: file.id, profileId: user.id, actor: "professional", type: share ? "search_link.shared" : "search_link.saved", payload: { url } });
  if (share) {
    const by = [me.first_name, me.last_name].filter(Boolean).join(" ");
    await db.from("messages").insert({ file_id: file.id, author_kind: "professional", author_id: user.id,
      body: `Here's your home search. It updates on its own as new ${file.journey === "rent" ? "rentals" : "homes"} hit the market, so you can come back to it any time: ${url}` });
    await notify("search_link", file.id, { body: url, author: by });
  }
  return NextResponse.json({ ok: true });
}
