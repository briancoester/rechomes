import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Team members may edit their own page; office staff and admins may edit anyone's. */
export async function canEditProfile(targetId?: string | null) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  const { data: me } = await supabase.from("profiles").select("id, role, active").eq("id", user.id).single();
  if (!me || me.active === false || !["staff", "admin", "agent", "loan_officer"].includes(me.role))
    return { error: NextResponse.json({ error: "Team members only" }, { status: 403 }) };
  const id = targetId || me.id;
  if (id !== me.id && !["staff", "admin"].includes(me.role))
    return { error: NextResponse.json({ error: "You can only edit your own page" }, { status: 403 }) };
  return { me, id };
}
