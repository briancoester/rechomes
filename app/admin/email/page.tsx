import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email delivery · My.REC.Homes" };

/** Ask Resend for an email's latest event. Only a fallback for messages the webhook never reported. Needs a full-access key. */
async function lookup(id: string): Promise<string | null> {
  try {
    const r = await fetch(`https://api.resend.com/emails/${id}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, cache: "no-store" });
    if (!r.ok) return r.status === 401 || r.status === 403 ? "denied" : null;
    return ((await r.json()) as any)?.last_event ?? null;
  } catch { return null; }
}

type Chip = { label: string; tone: "ok" | "bad" | "warn" | "dim" };
const KIND: Record<string, string> = { tour_invite: "Tour invite", checkin: "Check-in", offer_received: "Offer", docs_delivered: "Documents", file_opened: "File opened", intake_complete: "Intake complete", invite: "Invite" };
const kindLabel = (k: string) => KIND[k] ?? (k.startsWith("drip_") ? "Education" : k.replace(/_/g, " "));

export default async function EmailDelivery({ searchParams }: { searchParams: { days?: string; show?: string } }) {
  await requireAdmin();
  const days = [7, 30, 90].includes(Number(searchParams.days)) ? Number(searchParams.days) : 7;
  const problemsOnly = searchParams.show === "problems";
  const db = supabaseAdmin();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  const { data } = await db.from("email_log")
    .select("id, created_at, kind, recipient, subject, status, provider_id").not("kind", "like", "sms_%").gte("created_at", since)
    .order("created_at", { ascending: false }).limit(500);
  const all = data ?? [];
  const ids = all.map((r: any) => r.provider_id).filter(Boolean) as string[];
  const { data: evs } = ids.length ? await db.from("email_events").select("provider_id, type, occurred_at").in("provider_id", ids) : { data: [] as any[] };
  const byId = new Map<string, Map<string, string>>();
  for (const e of evs ?? []) { const m = byId.get(e.provider_id) ?? new Map(); m.set(e.type, e.occurred_at); byId.set(e.provider_id, m); }

  const webhookOn = !!process.env.RESEND_WEBHOOK_SECRET;
  const canAsk = !!process.env.RESEND_API_KEY;
  // Fallback for messages with no recorded events (older ones, or webhook not set up yet): newest 40 only.
  const need = all.filter((r: any) => r.status === "sent" && r.provider_id && !byId.has(r.provider_id)).slice(0, 40);
  const looked = canAsk ? await Promise.all(need.map((r: any) => lookup(r.provider_id))) : [];
  const denied = looked.includes("denied");
  need.forEach((r: any, i: number) => { const ev = looked[i]; if (ev && ev !== "denied") byId.set(r.provider_id, new Map([[ev, r.created_at]])); });

  const rows = all.map((r: any) => {
    const e = byId.get(r.provider_id ?? "") ?? new Map<string, string>();
    const has = (t: string) => e.has(t);
    const clicked = has("clicked"), opened = clicked || has("opened"), bounced = has("bounced"), spam = has("complained"), blocked = has("suppressed") || has("failed");
    const delivered = has("delivered") || opened;
    const chips: Chip[] = [];
    if (r.status === "failed") chips.push({ label: "Failed to send", tone: "bad" });
    else if (r.status !== "sent") chips.push({ label: "Not sent (logged only)", tone: "dim" });
    else {
      chips.push({ label: "Sent", tone: "ok" });
      if (bounced) chips.push({ label: "Bounced", tone: "bad" });
      else if (blocked) chips.push({ label: "Blocked", tone: "bad" });
      else if (delivered) chips.push({ label: "Delivered", tone: "ok" });
      else if (has("delivery_delayed")) chips.push({ label: "Delayed", tone: "warn" });
      else chips.push({ label: "Awaiting delivery", tone: "dim" });
      if (opened) chips.push({ label: "Opened", tone: "ok" });
      if (clicked) chips.push({ label: "Clicked", tone: "ok" });
      if (spam) chips.push({ label: "Marked as spam", tone: "bad" });
    }
    const problem = r.status === "failed" || bounced || blocked || spam || (r.status === "sent" && !delivered && !!r.provider_id && Date.now() - new Date(r.created_at).getTime() > 3_600_000 && (webhookOn || byId.has(r.provider_id)));
    return { r, chips, sent: r.status === "sent", delivered, opened, clicked, bounced, spam, blocked, delayed: has("delivery_delayed") && !delivered, problem, tracked: !!r.provider_id };
  });

  const sent = rows.filter((x) => x.sent).length;
  const n = (f: (x: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const pct = (v: number) => (sent ? ` · ${Math.round((v / sent) * 100)}%` : "");
  const tiles: { label: string; v: number; sub?: string; tone?: "bad" | "warn" }[] = [
    { label: "Sent", v: sent, sub: `Last ${days} days` },
    { label: "Delivered", v: n((x) => x.delivered), sub: `of sent${pct(n((x) => x.delivered))}` },
    { label: "Opened", v: n((x) => x.opened), sub: `of sent${pct(n((x) => x.opened))}` },
    { label: "Clicked", v: n((x) => x.clicked), sub: `of sent${pct(n((x) => x.clicked))}` },
    { label: "Bounced or blocked", v: n((x) => x.bounced || x.blocked), tone: n((x) => x.bounced || x.blocked) ? "bad" : undefined },
    { label: "Marked as spam", v: n((x) => x.spam), tone: n((x) => x.spam) ? "bad" : undefined },
    { label: "Delayed", v: n((x) => x.delayed), tone: n((x) => x.delayed) ? "warn" : undefined },
    { label: "Failed to send", v: n((x) => x.r.status === "failed"), tone: n((x) => x.r.status === "failed") ? "bad" : undefined },
  ];
  const shown = (problemsOnly ? rows.filter((x) => x.problem) : rows).slice(0, 200);
  const fmt = (t: string) => new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const link = (d: number, p: boolean) => `/admin/email?days=${d}${p ? "&show=problems" : ""}`;
  const tone = (t: Chip["tone"]) => (t === "ok" ? { color: "var(--harbor)", borderColor: "var(--harbor)" } : t === "bad" ? { color: "var(--warn)", borderColor: "var(--warn)", fontWeight: 700 } : t === "warn" ? { color: "var(--brass-deep, #8a5a00)", borderColor: "var(--brass-deep, #8a5a00)" } : { color: "var(--muted)" });

  return (
    <div className="stack bleed">
      <Link href="/admin" className="muted small">← Pipeline</Link>
      <h1>Email delivery</h1>
      <p className="lead" style={{ margin: 0 }}>What happened to every email after we handed it to our email service: sent, delivered, opened, clicked, bounced or marked as spam.</p>

      {!webhookOn && (
        <div className="card" style={{ borderColor: "var(--warn)" }}>
          <b>One-time setup so Delivered, Opened and Clicked fill in automatically</b>
          <ol className="small" style={{ margin: "8px 0 0", paddingLeft: 20 }}>
            <li>In Resend, open <b>Webhooks</b> and add an endpoint with this address: <b>{(process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "")}/api/webhooks/resend</b>. Tick every email event.</li>
            <li>Copy the <b>Signing secret</b> Resend shows you. Put it in Netlify as <b>RESEND_WEBHOOK_SECRET</b> and redeploy. Never paste it in chat.</li>
            <li>In Resend, open <b>Domains</b>, pick your sending domain, and turn on <b>Open tracking</b> and <b>Click tracking</b>.</li>
          </ol>
        </div>
      )}
      {denied && !webhookOn && <p className="muted small" style={{ margin: 0 }}>The site&apos;s Resend key can only send, so it can&apos;t look up older emails. The setup above fixes this going forward.</p>}

      <div className="kpis">
        {tiles.map((t) => (
          <div key={t.label} className={"kpi static" + (t.tone ? " warn" : "")}><span>{t.label}</span><b>{t.v}</b><em>{t.sub ?? " "}</em></div>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>Opens are an estimate. Some mail apps open messages in the background and some block the tracking, so a message can show as not opened even if it was read. Clicks are the most reliable sign.</p>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <nav className="seg tabs" aria-label="Time range">
          {[7, 30, 90].map((d) => <Link key={d} href={link(d, problemsOnly)} style={{ display: "inline-flex", alignItems: "center", minHeight: 40, padding: "6px 14px", textDecoration: "none", color: days === d ? "var(--harbor)" : "var(--ink)", background: days === d ? "var(--harbor-soft)" : "none", fontWeight: days === d ? 600 : 400 }}>{d} days</Link>)}
        </nav>
        <Link className="btn ghost sm" href={link(days, !problemsOnly)}>{problemsOnly ? "Show all emails" : `Problems only (${rows.filter((x) => x.problem).length})`}</Link>
        <span className="muted small">{shown.length} email{shown.length === 1 ? "" : "s"}{rows.length >= 500 ? " (newest 500)" : ""}</span>
      </div>

      <div className="ptable-wrap">
        <table className="ptable" style={{ minWidth: 820 }}>
          <thead><tr><th style={{ padding: "11px 12px" }}>When</th><th style={{ padding: "11px 12px" }}>To</th><th style={{ padding: "11px 12px" }}>Email</th><th style={{ padding: "11px 12px" }}>What happened</th></tr></thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={4} className="muted">{problemsOnly ? "No problems in this period." : "No emails in this period."}</td></tr>}
            {shown.map(({ r, chips, tracked }) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: "nowrap" }}>{fmt(r.created_at)}</td>
                <td style={{ wordBreak: "break-all" }}>{r.recipient}</td>
                <td><b style={{ display: "block" }}>{r.subject}</b><span className="sub">{kindLabel(r.kind)}</span></td>
                <td>
                  {chips.map((c) => <span key={c.label} className="tag" style={{ marginRight: 4, display: "inline-block", ...tone(c.tone) }}>{c.label}</span>)}
                  {r.status === "sent" && !tracked && <span className="sub">Older message, no tracking</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
