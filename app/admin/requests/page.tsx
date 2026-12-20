import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { OPEN_STATUSES } from "@/lib/services";
import RequestRow, { type AdminReq } from "@/components/RequestRow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Service requests · My.REC.Homes" };

export default async function Requests({ searchParams }: { searchParams: { view?: string } }) {
  await requireStaff();
  const closed = searchParams.view === "closed";
  const supabase = supabaseServer();
  const { data } = await supabase.from("service_requests")
    .select(`id, service, note, status, quote_amount, quote_note, created_at, file_id,
             owner:profiles!service_requests_owner_id_fkey (first_name, last_name, email, phone),
             files:file_id (file_number, data)`)
    .in("status", closed ? ["done", "declined", "cancelled"] : OPEN_STATUSES)
    .order("created_at", { ascending: closed ? false : true }).limit(200);

  const rows: AdminReq[] = (data ?? []).map((x: any) => ({
    id: x.id, service: x.service, note: x.note, status: x.status, quote_amount: x.quote_amount, quote_note: x.quote_note,
    created_at: x.created_at, file_id: x.file_id, file_number: x.files?.file_number ?? null,
    client: [x.owner?.first_name, x.owner?.last_name].filter((n: string) => n && n !== "Friend").join(" ") || x.owner?.email || "Client",
    email: x.owner?.email ?? null, phone: x.owner?.phone ?? null,
    address: [x.files?.data?.street, x.files?.data?.city].filter(Boolean).join(", ") || null,
  }));
  // New requests first: they are waiting on a quote.
  if (!closed) rows.sort((a, b) => Number(b.status === "new") - Number(a.status === "new"));
  const waiting = rows.filter((r) => r.status === "new").length;

  return (
    <div className="stack">
      <p><Link href="/admin" className="muted small">← Files</Link></p>
      <h1>Service requests</h1>
      <nav className="seg" aria-label="Request views" style={{ alignSelf: "flex-start" }}>
        {[["open", "Open", "/admin/requests"], ["closed", "Closed", "/admin/requests?view=closed"]].map(([k, l, h]) => (
          <Link key={k} href={h} aria-current={(k === "closed") === closed ? "page" : undefined}
            style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "8px 14px", textDecoration: "none",
              color: (k === "closed") === closed ? "var(--harbor)" : "var(--ink)", background: (k === "closed") === closed ? "var(--harbor-soft)" : "none",
              fontWeight: (k === "closed") === closed ? 600 : 400, borderLeft: k === "closed" ? "1px solid var(--line)" : 0 }}>{l}</Link>
        ))}
      </nav>
      <p className="muted small">{closed ? `${rows.length} closed.` : `${rows.length} open${waiting ? ` · ${waiting} waiting for a quote` : ""}.`}</p>
      {rows.length === 0 && <div className="card"><p className="muted" style={{ margin: 0 }}>{closed ? "Nothing closed yet." : "No open requests. New ones appear here the moment a client taps a service."}</p></div>}
      {rows.map((r) => <RequestRow key={r.id} r={r} />)}
    </div>
  );
}
