import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";

/**
 * A client claims their invite. The token proves they got our email, so we send them a
 * one-time sign-in link for that address — the account is theirs from the first click.
 */
export async function POST(req: Request) {
  const { token } = await req.json();
  if (!token) return NextResponse.json({ error: "Missing token" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data: invite } = await admin
    .from("invites")
    .select("id, email, first_name, file_id, accepted_at, expires_at, prefill")
    .eq("token", token).maybeSingle();

  if (!invite) return NextResponse.json({ error: "That invite link isn't valid." }, { status: 404 });
  if (new Date(invite.expires_at) < new Date())
    return NextResponse.json({ error: "That invite has expired. Ask your agent to send a new one." }, { status: 410 });

  const want = (invite as any).prefill?.next;
  const next = typeof want === "string" && want.startsWith("/") && !want.startsWith("//") ? want : invite.file_id ? `/file/${invite.file_id}` : "/portal";
  const { data: link, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: invite.email,
    options: { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !link?.properties?.action_link)
    return NextResponse.json({ error: "Could not start your session. Try again." }, { status: 500 });

  if (!invite.accepted_at) {
    await admin.from("invites").update({ accepted_at: new Date().toISOString() }).eq("id", invite.id);
    await logEvent({ fileId: invite.file_id, actor: "client", type: "invite.accepted",
      payload: { email: invite.email } });
  }

  return NextResponse.json({ ok: true, signInUrl: link.properties.action_link });
}
