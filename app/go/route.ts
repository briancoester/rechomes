import { NextResponse, type NextRequest } from "next/server";
import { getMe, landingFor } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notifyNewSignup } from "@/lib/notify";
import { parseGoals } from "@/lib/icons";
import { getPublicAgent } from "@/lib/agent";
import { logEvent } from "@/lib/events";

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
    if (claimed?.length && me.role === "client") {
      // Arrived from an agent's page: tie this client to that agent (first sign-in only).
      let agent: { id: string; first_name: string; last_name: string | null; email: string } | null = null;
      const slug = (new URL(req.url).searchParams.get("agent") || "").toLowerCase().slice(0, 40);
      if (slug) {
        const found = await getPublicAgent(slug);
        if (found) {
          const { data: a } = await supabaseAdmin().from("profiles").select("id, first_name, last_name, email").eq("id", found.id).single();
          agent = a ?? null;
          if (agent) {
            await supabaseAdmin().from("profiles").update({ referred_by: agent.id }).eq("id", me.id).is("referred_by", null);
            await logEvent({ profileId: me.id, actor: "client", type: "client.referred", payload: { agent_id: agent.id, slug } });
          }
        }
      }
      await notifyNewSignup({ id: me.id, email: me.email, first_name: me.first_name, goals: parseGoals(new URL(req.url).searchParams.get("goals")), agent });
    }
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
