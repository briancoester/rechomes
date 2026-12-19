import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Me = {
  id: string; email: string; first_name: string; last_name: string | null; role: string; active: boolean;
};

export const STAFF = ["staff", "admin", "agent", "loan_officer"];

export const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  staff: "Office staff",
  agent: "Agent",
  loan_officer: "Loan officer",
  client: "Client",
};

/** Where a person belongs after signing in. */
export const landingFor = (role?: string | null) => (role && STAFF.includes(role) ? "/admin" : "/portal");

export async function getMe(): Promise<Me | null> {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles").select("id, email, first_name, last_name, role, active").eq("id", user.id).single();
  if (!data) return null;
  const me = data as Me;
  // A deactivated person is treated as an ordinary client: no staff access anywhere.
  return me.active === false ? { ...me, role: "client" } : me;
}

/** Anyone on the team: staff, admin, agents, loan officers. */
export async function requireStaff(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/staff");
  if (!STAFF.includes(me.role)) redirect("/portal");
  return me;
}

/** Office only: staff and admin. Agents cannot invite clients or reassign files. */
export async function requireAdmin(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/staff");
  if (!["staff", "admin"].includes(me.role)) redirect("/admin");
  return me;
}

/** Admins only: the people who manage the team itself. */
export async function requireOwner(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/staff");
  if (me.role !== "admin") redirect("/admin");
  return me;
}

export const isStaffRole = (role?: string) => !!role && STAFF.includes(role);
