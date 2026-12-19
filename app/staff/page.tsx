import { redirect } from "next/navigation";
import SignIn from "@/components/SignIn";
import { getMe, landingFor } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team sign-in · My.REC.Homes" };

/** The team's own front door: https://<site>/staff. Admins, staff, agents, loan officers. */
export default async function StaffSignIn() {
  const me = await getMe();
  if (me) redirect(landingFor(me.role));
  return <SignIn staff next="/admin" />;
}
