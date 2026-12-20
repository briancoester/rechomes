import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { SITE, photoUrl } from "@/lib/agent";
import AgentProfileEditor, { type EditorProfile } from "@/components/AgentProfileEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "My agent page · My.REC.Homes" };

export default async function ProfilePage({ searchParams }: { searchParams: { for?: string } }) {
  const me = await requireStaff();
  const target = searchParams.for && ["staff", "admin"].includes(me.role) ? searchParams.for : me.id;
  const { data } = await supabaseAdmin().from("profiles")
    .select("id, first_name, last_name, role, title, tagline, bio, photo_path, brokerage, license_number, service_areas, specialties, languages, years_experience, public_phone, public_email, social, slug, public_profile")
    .eq("id", target).single();
  if (!data) redirect("/admin");
  const p = data as unknown as EditorProfile;
  return (
    <div className="stack">
      <p><Link href={target === me.id ? "/admin" : "/admin/team"} className="muted small">← {target === me.id ? "Files" : "Team"}</Link></p>
      <h1>{target === me.id ? "My agent page" : `${p.first_name}'s agent page`}</h1>
      <p className="lead" style={{ marginTop: 0 }}>
        This is the public page clients find on Google or reach from your link or QR code. Anyone who gets started there is tied to you and assigned to you automatically.
      </p>
      <AgentProfileEditor p={p} site={SITE()} photo={photoUrl(p.photo_path)} />
    </div>
  );
}
