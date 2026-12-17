import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Where Google (and the magic link) land. Exchanges the code for a session cookie.
 * The profiles row is created by the on_auth_user_created trigger, not here.
 */
export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next");
  const destination = new URL(origin + (next?.startsWith("/") && !next.startsWith("//") ? next : "/portal"));
  const supabase = supabaseServer();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(destination);
  } else if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type: type as any });
    if (!error) return NextResponse.redirect(destination);
  }
  return NextResponse.redirect(`${origin}/?error=auth`);
}
