import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email delivery · My.REC.Homes" };

const WORDS: Record<string, string> = {
  delivered: "Delivered", sent: "Sent, not confirmed yet", bounced: "Bounced (the mailbox refused it)", complained: "Marked as spam",
  delivery_delayed: "Delayed", opened: "Opened", clicked: "Clicked", suppressed: "Blocked (address is on a no-send list)", failed: "Failed", queued: "Queued",
};

/** Ask Resend what happened to each email after we handed it over. Needs a full-access Resend key; otherwise says so. */
async function lookup(id: string): Promise<string | null> {
  try {
    const r = await fetch(`https://api.resend.com/emails/${id}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, cache: "no-store" });
    if (!r.ok) return r.status === 401 || r.status === 403 ? "denied" : null;
    return ((await r.json()) as any)?.last_event ?? null;
  } catch { return null; }
}

export default async function EmailDelivery() {
  await requireAdmin();
  const { data } = await supabaseAdmin().from("email_log")
    .select("id, created_at, kind, recipient, subject, status, provider_id").not("kind", "like", "sms_%").order("created_at", { ascending: false }).limit(60);
  const rows = data ?? [];
  const canAsk = !!process.env.RESEND_API_KEY;
  const events = await Promise.all(rows.map((r: any) => (canAsk && r.provider_id ? lookup(r.provider_id) : Promise.resolve(null))));
  const denied = events.includes("denied");
  const fmt = (t: string) => new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="stack">
      <Link href="/admin" className="muted small">← Client files</Link>
      <h1>Email delivery</h1>
      <p className="lead">The last 60 emails the portal sent. &ldquo;Sent&rdquo; means our email service accepted it. The last column shows what happened after that.</p>
      {denied && <div className="card" style={{ borderColor: "var(--warn)" }}><p className="small">Resend would not share delivery results with the key the site uses (it can only send). Open <b>resend.com → Emails</b> to see delivered, bounced or blocked for each message, or give the site a full-access key in Netlify.</p></div>}
      {!canAsk && <div className="card"><p className="small">No email key is set on the site, so nothing can be sent or checked.</p></div>}
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".9rem" }}>
          <thead><tr style={{ textAlign: "left" }}><th style={{ padding: 10 }}>When</th><th>To</th><th>Subject</th><th>Result</th></tr></thead>
          <tbody>
            {rows.map((r: any, i: number) => {
              const ev = events[i];
              const result = r.status !== "sent" ? (r.status === "failed" ? "Failed to send" : "Not sent (logged only)")
                : ev && ev !== "denied" ? (WORDS[ev] ?? ev) : r.provider_id ? "Sent" : "Sent (older message, no tracking)";
              const bad = ["bounced", "complained", "suppressed", "failed"].includes(ev ?? "") || r.status === "failed";
              return (
                <tr key={r.id} style={{ borderTop: "1px solid var(--line)", verticalAlign: "top" }}>
                  <td style={{ padding: 10, whiteSpace: "nowrap" }}>{fmt(r.created_at)}</td>
                  <td style={{ padding: "10px 8px" }}>{r.recipient}</td>
                  <td style={{ padding: "10px 8px" }}>{r.subject}</td>
                  <td style={{ padding: "10px 8px", fontWeight: bad ? 700 : 400, color: bad ? "var(--bad, #b3261e)" : undefined }}>{result}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
