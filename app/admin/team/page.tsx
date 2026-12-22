import Link from "next/link";
import { headers } from "next/headers";
import { requireOwner } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import TeamManager, { type Member } from "@/components/TeamManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team · My.REC.Homes" };

export default async function TeamPage() {
  const me = await requireOwner();
  const { data } = await supabaseAdmin()
    .from("profiles")
    .select("id, email, first_name, last_name, role, title, license_number, company, phone, active")
    .order("created_at", { ascending: true });

  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const site = (process.env.NEXT_PUBLIC_SITE_URL || (host ? `${proto}://${host}` : "")).replace(/\/$/, "");

  return (
    <div className="stack">
      <p><Link href="/admin" className="muted small">← Files</Link></p>
      <h1>Team</h1>
      <TeamManager
        members={(data ?? []) as Member[]}
        meId={me.id}
        ownerEmail={(process.env.OWNER_EMAIL || "brian@rec.homes").toLowerCase()}
        staffUrl={`${site}/staff`}
      />
    </div>
  );
}
