import { redirect } from "next/navigation";
import ProfileStep from "@/components/ProfileStep";
import { supabaseServer } from "@/lib/supabase/server";
import { getMe, landingFor } from "@/lib/auth";
import { parseGoals } from "@/lib/icons";

export const dynamic = "force-dynamic";

/** After the code is confirmed: collect name, phone and text consent once, then walk through each goal. */
export default async function Welcome({ searchParams }: { searchParams: { goals?: string } }) {
  const me = await getMe();
  if (!me) redirect("/");
  const goals = parseGoals(searchParams.goals);
  const [first, ...rest] = goals;
  const dest = first ? `/start/${first}${rest.length ? `?q=${rest.join(",")}` : ""}` : landingFor(me.role);
  const complete = me.first_name && me.first_name !== "Friend" && !!me.last_name;
  if (complete) redirect(dest);
  const { data: asked } = await supabaseServer().from("profiles").select("sms_asked_at").eq("id", me.id).single();
  return <ProfileStep dest={dest} total={goals.length} smsAsked={!!asked?.sms_asked_at} />;
}
