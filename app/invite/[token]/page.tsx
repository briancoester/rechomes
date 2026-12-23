import { supabaseAdmin } from "@/lib/supabase/server";
import AcceptInvite from "@/components/AcceptInvite";
import { JOURNEYS } from "@/lib/framework";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: { token: string } }) {
  const { data: invite } = await supabaseAdmin()
    .from("invites")
    .select("first_name, journey, note, expires_at, file_id, invited_by, prefill, profiles:invited_by (first_name, last_name)")
    .eq("token", params.token).maybeSingle();

  if (!invite)
    return (
      <div className="stack">
        <h1>That link isn&apos;t valid</h1>
        <p className="muted">It may have been replaced by a newer one. Ask your agent to send another.</p>
      </div>
    );

  if (new Date(invite.expires_at) < new Date())
    return (
      <div className="stack">
        <h1>This invite has expired</h1>
        <p className="muted">Ask your agent to send a new one and it will work right away.</p>
      </div>
    );

  const from: any = invite.profiles;
  const fromName = from ? `${from.first_name} ${from.last_name ?? ""}`.trim() : "Your agent";
  const label = invite.journey ? JOURNEYS[invite.journey]?.label.toLowerCase() : null;

  if ((invite as any).prefill?.source === "calculator") return (
    <div className="stack">
      <h1>{invite.first_name}, your sheet is saved.</h1>
      <p className="muted">Your free My.REC.Homes account is ready. Open it to see your saved sheet, change the numbers any time and keep every version in one place.</p>
      <AcceptInvite token={params.token} label="Open my saved sheet" />
      <p className="disclaim">Clicking above signs you in. There is no password to create.</p>
    </div>
  );

  return (
    <div className="stack">
      <h1>{invite.first_name}, your portal is ready.</h1>
      <p className="muted">
        {fromName} at Real Estate Connection set up your account{label ? ` and opened a file to ${label}` : ""}.
        Everything for this transaction lives here: documents, appointments, and messages with your team.
      </p>
      {invite.note && <div className="card"><p style={{ margin: 0 }}>{invite.note}</p><p className="muted small" style={{ marginBottom: 0 }}>— {fromName}</p></div>}
      <AcceptInvite token={params.token} />
      <p className="disclaim">
        Clicking below signs you in — there is no password to create. You can also sign in with
        Google later using this same email address.
      </p>
    </div>
  );
}
