import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Me = {
  id: string; email: string; first_name: string; last_name: string | null; role: string;
};

export async function getMe(): Promise<Me | null> {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles").select("id, email, first_name, last_name, role").eq("id", user.id).single();
  return (data as Me) ?? null;
}

const STAFF = ["staff", "admin", "agent", "loan_officer"];

/** Anyone on the team: staff, admin, agents, loan officers. */
export async function requireStaff(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/");
  if (!STAFF.includes(me.role)) redirect("/portal");
  return me;
}

/** Office only: staff and admin. Agents cannot invite clients or reassign files. */
export async function requireAdmin(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/");
  if (!["staff", "admin"].includes(me.role)) redirect("/admin");
  return me;
}

export const isStaffRole = (role?: string) => !!role && STAFF.includes(role);
