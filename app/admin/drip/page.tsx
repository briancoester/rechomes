import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import { DRIP, DRIP_DAYS, DRIP_JOURNEYS } from "@/lib/dripContent";
import { buildDrip, dripReady } from "@/lib/drip";
import DripTest from "@/components/DripTest";

export const dynamic = "force-dynamic";
export const metadata = { title: "Education emails · My.REC.Homes" };
const NAMES: Record<string, string> = { buy: "Buying", sell: "Selling", rent: "Renting", listing: "List a rental", finance: "Financing" };

export default async function DripPage({ searchParams }: { searchParams: { j?: string } }) {
  const me: any = await requireAdmin();
  const j = DRIP_JOURNEYS.includes(searchParams.j ?? "") ? (searchParams.j as string) : "buy";
  const db = supabaseAdmin();
  const { data: prof } = await db.from("profiles").select("id, first_name, last_name, title, tagline, public_phone, public_email, email, photo_path, slug, public_profile, role").eq("id", me.id).single();
  const { data: files } = await db.from("files").select("drip_step").eq("journey", j).eq("status", "active");
  const at = (n: number) => (files ?? []).filter((f: any) => f.drip_step === n).length;
  const on = process.env.DRIP_ENABLED === "on", addr = !!process.env.MAILING_ADDRESS;
  return (
    <div className="stack">
      <p className="muted small"><Link href="/admin">← Admin</Link></p>
      <h1>Education emails</h1>
      <p className="lead">Twelve short emails per journey, sent on day {DRIP_DAYS.join(", ")} after a file opens. Each has one button, your agent's card, and an unsubscribe link.</p>
      <div className="card">
        <b>{on && addr ? "Sending is ON" : "Sending is OFF"}</b>
        <ul className="small" style={{ margin: "6px 0 0 18px" }}>
          <li>{on ? "✓" : "✗"} Switch: set <code>DRIP_ENABLED</code> to <code>on</code> in Netlify</li>
          <li>{addr ? "✓" : "✗"} Mailing address (required by law): set <code>MAILING_ADDRESS</code> in Netlify</li>
        </ul>
        <p className="small muted" style={{ margin: "8px 0 0" }}>Review the emails below, send yourself tests, then turn it on.</p>
      </div>
      <nav className="jbtns" aria-label="Journeys">
        {DRIP_JOURNEYS.map((k) => <Link key={k} href={`/admin/drip?j=${k}`} className={k === j ? "on" : ""} aria-current={k === j ? "page" : undefined}>{NAMES[k]}</Link>)}
      </nav>
      {DRIP[j].map((m, i) => {
        const mail = buildDrip({ journeyKey: j, step: i, fileId: "00000000-0000-0000-0000-000000000000", ownerId: me.id, first: "Alex", voice: prof as any, searchLink: "https://matrix.brightmls.com/Matrix/Public/Portal.aspx?ID=sample" });
        return (
          <details key={i} className="card">
            <summary><b>Day {DRIP_DAYS[i]}</b> · {mail.subject} <span className="tag">{at(i + 1)} sent, {at(i)} next</span></summary>
            <p className="small muted" style={{ margin: "8px 0" }}>Preview line: {m.p}</p>
            <iframe title={mail.subject} srcDoc={mail.html} style={{ width: "100%", height: 640, border: "1px solid #dce1e8", borderRadius: 10 }} />
            <p style={{ marginTop: 8 }}><DripTest journey={j} step={i} /></p>
          </details>
        );
      })}
    </div>
  );
}
