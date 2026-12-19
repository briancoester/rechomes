import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Ends the session and returns to the right front door (team vs client). */
export async function POST(req: NextRequest) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  let team = false;
  if (user) {
    const { data } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    team = !!data && ["staff", "admin", "agent", "loan_officer"].includes(data.role);
  }
  await supabase.auth.signOut();
  // 303 so the browser follows the POST with a GET.
  return NextResponse.redirect(new URL(team ? "/staff" : "/", req.url), { status: 303 });
}
