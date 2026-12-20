import Link from "next/link";
import type { Metadata } from "next";
import CheckinForm from "@/components/CheckinForm";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyCheckin } from "@/lib/checkin";
import { CHECKIN_STATUS } from "@/lib/checkinStatus";
import { journey } from "@/lib/framework";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quick check-in · My.REC.Homes", robots: { index: false, follow: false } };

/** Opened from the 90-day check-in email. Nothing happens until the person taps a button. */
export default async function CheckinPage({ params }: { params: { token: string } }) {
  const fileId = verifyCheckin(params.token);
  const { data: f } = fileId
    ? await supabaseAdmin().from("files").select("id, journey, status, snoozed_until, last_checkin_status, last_checkin_at, profiles:owner_id (first_name)").eq("id", fileId).single()
    : { data: null };
  if (!f)
    return (
      <div className="stack">
        <h1>This link has expired</h1>
        <p className="lead">Sign in to see your file and update where things stand.</p>
        <Link className="btn" href="/">Sign in</Link>
      </div>
    );
  const goal = journey((f as any).journey).label.toLowerCase();
  const first = (f as any).profiles?.first_name;
  return (
    <div className="stack">
      <h1>{first && first !== "Friend" ? `Hi ${first}, how are things?` : "How are things going?"}</h1>
      <p className="lead">A quick check-in on your {goal}. One tap is all we need.</p>
      <div className="card">
        <CheckinForm token={params.token} goal={goal} status={f.status} snoozedUntil={f.snoozed_until}
          lastCheckin={f.last_checkin_status && f.last_checkin_at ? `${CHECKIN_STATUS[f.last_checkin_status] ?? ""} (${new Date(f.last_checkin_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })})` : null} />
      </div>
      <p className="fine"><Link href={`/file/${f.id}`}>Open my file</Link> to see messages and documents. You can also reply to the email we sent.</p>
    </div>
  );
}
