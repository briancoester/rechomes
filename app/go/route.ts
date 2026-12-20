import { NextResponse, type NextRequest } from "next/server";
import { getMe, landingFor } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notifyNewSignup } from "@/lib/notify";
import { parseGoals } from "@/lib/icons";

/** One door in: send each person to where they belong. Staff to /admin, clients to /portal. */
export async function GET(req: NextRequest) {
  const me = await getMe();
  const origin = new URL(req.url).origin;
  if (!me) return NextResponse.redirect(`${origin}/`);

  // First sign-in only: claim the welcome atomically so it can't be sent twice.
  try {
    const { data: claimed } = await supabaseAdmin().from("profiles")
      .update({ welcomed_at: new Date().toISOString() })
      .eq("id", me.id).is("welcomed_at", null).select("id");
    if (claimed?.length && me.role === "client")
      await notifyNewSignup({ id: me.id, email: me.email, first_name: me.first_name, goals: parseGoals(new URL(req.url).searchParams.get("goals"))});
  } catch (e) {
    console.error("welcome step failed", e);
  }

  // New clients arrive with the goals they chose on the get-started page; send them to the welcome step.
  const goals = parseGoals(new URL(req.url).searchParams.get("goals")).join(",");
  // A client who signed in without finishing their profile (new account, code entered on the sign-in side) also passes through it.
  const incomplete = !me.first_name || me.first_name === "Friend" || !me.last_name;
  if (me.role === "client" && (goals || incomplete)) return NextResponse.redirect(`${origin}/welcome${goals ? `?goals=${goals}` : ""}`);
  return NextResponse.redirect(`${origin}${landingFor(me.role)}`);
}
