import { Fragment } from "react";
import { displayPhone } from "@/lib/phone";
import { joinList } from "@/lib/summary";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { JOURNEYS, journey, fileTitle, money, hasValue } from "@/lib/framework";
import AdminFilePanel from "@/components/AdminFilePanel";
import AdminDocuments from "@/components/AdminDocuments";
import JumpNav from "@/components/JumpNav";
import AdminTours from "@/components/AdminTours";
import AdminOffers, { type Offer } from "@/components/AdminOffers";
import StageTracker from "@/components/StageTracker";
import { signTenant } from "@/lib/tenantToken";
import { site } from "@/lib/notify";
import AdminSearchLink from "@/components/AdminSearchLink";
import AdminNewRequest from "@/components/AdminNewRequest";
import AdminTenants, { type Tenant, type Lease } from "@/components/AdminTenants";
import FileTeam, { type Person } from "@/components/FileTeam";
import FileLog, { type LogEntry } from "@/components/FileLog";
import TourPicker from "@/components/TourPicker";
import { authorNames } from "@/lib/authors";
import { dayLabel, tourDays } from "@/lib/tours";
import { blockText } from "@/lib/tourText";
import RequestRow, { type AdminReq } from "@/components/RequestRow";
import SheetCard from "@/components/SheetCard";
import { sheetKindFor } from "@/lib/calc/kinds";

export const dynamic = "force-dynamic";

export default async function AdminFile({ params }: { params: { id: string } }) {
  const me = await requireStaff();
  const supabase = supabaseServer();

  const [file, messages, notes, docs, tasks, report, assignment, pros, events, offerRows, offerDocs] = await Promise.all([
    supabase.from("files").select("*, profiles:owner_id (first_name, last_name, email, phone, sms_consent)")
      .eq("id", params.id).single(),
    supabase.from("messages").select("id, author_id, author_kind, body, created_at")
      .eq("file_id", params.id).order("created_at"),
    supabase.from("notes").select("id, author_id, body, created_at")
      .eq("file_id", params.id).order("created_at", { ascending: false }),
    supabase.from("documents").select("id, folder, name, created_at")
      .eq("file_id", params.id).is("deleted_at", null).is("offer_id", null).order("created_at", { ascending: false }),
    supabase.from("tasks").select("id, label, completed_at").eq("file_id", params.id).order("created_at"),
    supabase.from("reports").select("low_value, high_value, narrative, delivered_at")
      .eq("file_id", params.id).not("delivered_at", "is", null)
      .order("delivered_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("assignments").select("role, professional_id, profiles:professional_id (first_name, last_name, phone, email, company)")
      .eq("file_id", params.id).is("released_at", null),
    supabase.from("profiles").select("id, first_name, last_name, role, company, phone, email").eq("active", true)
      .in("role", ["agent", "loan_officer", "staff", "admin"]).order("first_name"),
    supabase.from("events").select("type, payload, created_at, actor_kind")
      .eq("file_id", params.id).order("created_at", { ascending: false }).limit(25),
    supabase.from("offers").select("*").eq("file_id", params.id).is("deleted_at", null).order("received_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("documents").select("id, name, offer_id").eq("file_id", params.id).is("deleted_at", null).not("offer_id", "is", null).order("created_at"),
  ]);
  const offers: Offer[] = (offerRows.data ?? []).map((o: any) => ({ ...o, docs: (offerDocs.data ?? []).filter((d: any) => d.offer_id === o.id).map((d: any) => ({ id: d.id, name: d.name })) }));

  if (file.error || !file.data) notFound();
  const { data: reqRows } = await supabase.from("service_requests")
    .select("id, service, note, status, quote_amount, quote_note, created_at, file_id").eq("file_id", params.id).order("created_at", { ascending: false });
  const { data: tourRows } = ["buy", "rent"].includes((file.data as any).journey)
    ? await supabase.from("tour_blocks").select("id, day, part, status, note").eq("file_id", params.id).order("day", { ascending: true }).limit(60)
    : { data: [] as any[] };
  const f: any = file.data;
  const sheetKind = sheetKindFor(f.journey);
  const { data: sheetRows } = sheetKind ? await supabase.from("calc_sheets").select("id, name, summary, updated_at").eq("file_id", f.id).eq("kind", sheetKind).is("deleted_at", null).order("updated_at", { ascending: false }) : { data: [] as any[] };
  const { data: sheetVersions } = sheetKind ? await supabase.from("calc_sheet_versions").select("id, sheet_id, version_no, name, summary, note, saved_by_name, saved_at").eq("file_id", f.id).eq("kind", sheetKind).order("version_no", { ascending: false }) : { data: [] as any[] };
  const todayET = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const needsTour = ["buy", "rent"].includes(f.journey) && f.status === "active" && f.stage_index <= 2 && !(tourRows ?? []).some((t: any) => ["requested", "confirmed"].includes(t.status) && t.day >= todayET);
  const J = JOURNEYS[f.journey] ?? journey(f.journey);
  const owner: any = f.profiles;
  const d = f.data ?? {};
  const names = await authorNames([...(messages.data ?? []).map((m: any) => m.author_id), ...(notes.data ?? []).map((n: any) => n.author_id)]);
  const clientFirst = owner?.first_name && owner.first_name !== "Friend" ? owner.first_name : "the client";
  const [tn, ls] = f.journey === "listing" ? await Promise.all([
    supabase.from("tenants").select("id, name, email, phone, is_primary, notes").eq("file_id", params.id).is("deleted_at", null).order("created_at"),
    supabase.from("lease_terms").select("*").eq("file_id", params.id).maybeSingle(),
  ]) : [null, null];
  const toPerson = (p: any, id: string): Person => ({ id, name: [p?.first_name, p?.last_name].filter((x: string) => x && x !== "Friend").join(" ") || p?.email || "Unnamed", role: p?.role ?? "", company: p?.company, phone: p?.phone ? displayPhone(p.phone) : null, email: p?.email });
  const people: Person[] = (pros.data ?? []).map((p: any) => toPerson(p, p.id));
  const current: Record<string, Person> = {};
  for (const a of (assignment.data ?? []) as any[]) if (["agent", "loan_officer", "staff"].includes(a.role) && !current[a.role]) current[a.role] = toPerson(a.profiles, a.professional_id);
  const logEntries: LogEntry[] = [
    ...(messages.data ?? []).map((m: any): LogEntry => ({
      id: "m" + m.id, at: m.created_at, body: m.body,
      kind: m.author_kind === "client" ? "message_in" : m.author_kind === "professional" ? "message_out" : m.author_kind === "ai" ? "ai" : "system",
      who: m.author_kind === "client" ? [owner?.first_name, owner?.last_name].filter(Boolean).join(" ") || "Client"
        : m.author_kind === "professional" ? (names.get(m.author_id) || "Team") : m.author_kind === "ai" ? "REC assistant" : "System" })),
    ...(notes.data ?? []).map((n: any): LogEntry => ({ id: "n" + n.id, at: n.created_at, body: n.body, kind: "note", who: names.get(n.author_id) || "Staff" })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const facts = J.steps.flatMap((s) =>
    s.fields.filter((fl) => hasValue(d[fl.k])).map((fl) => {
      const v = d[fl.k];
      const display = Array.isArray(v) ? joinList(v)
        : v && typeof v === "object" ? Object.entries(v).map(([k, val]) => `${k}: ${val}`).join(" · ")
        : fl.t === "money" ? money(v) || String(v) : String(v);
      return { label: fl.l.replace(/\?$/, ""), display };
    })
  );

  return (
    <div className="stack">
      <Link className="linkbtn" href="/admin" style={{ paddingLeft: 0 }}>← All files</Link>

      <div className="card">
        <span className="n muted small">{f.file_number} · {J.label}</span>
        <h1 style={{ marginTop: 4 }}><Link href={`/admin/client/${f.owner_id}`} style={{ color: "inherit", textDecoration: "none" }}>{owner?.first_name} {owner?.last_name ?? ""}</Link></h1>
        {f.status !== "active" && (
          <p style={{ margin: "6px 0 0" }}>
            <span className="tag" style={{ color: "var(--warn)", borderColor: "var(--warn)" }}>
              {f.status === "lost" ? "Lost Client" : f.snoozed_until
                ? `Snoozed until ${new Date(f.snoozed_until).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}` : f.status}
            </span>
          </p>
        )}
        <p className="muted" style={{ margin: "4px 0 0" }}>
          {owner?.email}{owner?.phone ? ` · ${displayPhone(owner.phone)}` : ""}
          {owner?.sms_consent ? " · texts OK" : " · no text consent"} · <Link href={`/admin/client/${f.owner_id}`}>Client profile / add a file</Link>
        </p>
        <StageTracker stages={J.stages as [string, string][]} index={Math.min(f.stage_index, J.stages.length - 1)} lost={f.status === "lost"} />
        <p className="muted small">
          {fileTitle(f)} · {f.status === "lost" ? "Lost Client" : J.stages[Math.min(f.stage_index, J.stages.length - 1)][0]} ·
          profile {Math.round(f.steps_done / J.steps.length * 100)}% ·
          {(docs.data ?? []).length} document{(docs.data ?? []).length === 1 ? "" : "s"}
        </p>
        <p className="muted small">
          {(assignment.data ?? []).length
            ? (assignment.data ?? []).map((a: any) =>
                `${a.profiles?.first_name} ${a.profiles?.last_name ?? ""} (${a.role.replace("_", " ")}${a.profiles?.company ? `, ${a.profiles.company}` : ""})`).join(" · ")
            : "Nobody assigned yet"}
          {["buy", "finance"].includes(f.journey) && !(assignment.data ?? []).some((a: any) => a.role === "loan_officer") && " · No loan officer yet (needed for pre-approval)"}
        </p>
        {f.status === "active" && f.next_checkin_at && (
          <p className="muted small">
            Next client check-in {new Date(f.next_checkin_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            {f.last_checkin_at ? ` · last heard ${new Date(f.last_checkin_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}
          </p>
        )}
        <JumpNav items={[
          { id: "log", label: "Messages & notes", count: logEntries.length },
          { id: "assign", label: "Team" },
          { id: "profile", label: "Fill out profile" },
          { id: "stage", label: "Stage" },
          { id: "status", label: "Status" },
          { id: "addtask", label: "Add task" },
          ...(["sell", "listing"].includes(f.journey) ? [{ id: "report", label: f.journey === "listing" ? "Rental analysis" : "Value report" }] : []),
          ...(["buy", "rent"].includes(f.journey) ? [{ id: "search", label: "MLS search link" }] : []),
          ...(["buy", "rent"].includes(f.journey) ? [{ id: "tours", label: needsTour ? "Tours · schedule" : "Tours", count: (tourRows ?? []).filter((t: any) => t.status === "requested").length }] : []),
          ...(f.journey === "sell" ? [{ id: "offers", label: "Offers", count: offers.length }] : []),
          ...(f.journey === "listing" ? [{ id: "tenant", label: "Tenant and lease", count: (tn?.data ?? []).length }] : []),
          ...(sheetKind ? [{ id: "numbers", label: sheetKind === "seller" ? "Net sheet" : "Acquisition sheet", count: (sheetRows ?? []).length }] : []),
          { id: "services", label: "Service requests", count: (reqRows ?? []).length },
          { id: "documents", label: "Documents", count: (docs.data ?? []).length },
          { id: "intake", label: "Intake answers" },
          { id: "activity", label: "Activity" },
          { id: "tasks", label: "Tasks" },
        ]} />
        {report.data && (
          <p className="small" style={{ marginTop: 8 }}>
            Report published: {money(report.data.low_value)} / {money(report.data.high_value)}
          </p>
        )}
      </div>

      <div className="card" id="log" style={{ scrollMarginTop: 12 }}>
        <FileLog fileId={f.id} entries={logEntries} clientName={clientFirst} />
      </div>

      <FileTeam fileId={f.id} journeyKey={f.journey} current={current as any} people={people} />

      {f.journey === "listing" && <AdminTenants fileId={f.id} tenants={(tn?.data ?? []) as Tenant[]} lease={(ls?.data ?? null) as Lease} requestLink={`${site()}/tenant/${signTenant(f.id)}`} />}

      <AdminFilePanel
        fileId={f.id}
        journeyKey={f.journey}
        stages={J.stages}
        stageIndex={f.stage_index}
        status={f.status}
        snoozedUntil={f.snoozed_until ?? null}
        fileNumber={f.file_number}
        canDelete={["staff", "admin"].includes(me.role)}
      />

      <div className="card" id="profile" style={{ scrollMarginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <b>{clientFirst}&apos;s profile: {Math.min(100, Math.round((f.steps_done / J.steps.length) * 100))}% complete</b>
          <p className="muted small" style={{ margin: "2px 0 0" }}>Fill it out for {clientFirst} from a call or meeting, or fix their answers.</p>
        </div>
        <Link className="btn" href={`/start/${f.journey}?file=${f.id}&back=${encodeURIComponent(`/admin/file/${f.id}`)}`}>
          {f.steps_done >= J.steps.length ? "Edit profile answers" : "Fill out profile"}
        </Link>
      </div>

      {["buy", "rent"].includes(f.journey) && (
        <div className="card" id="search" style={{ scrollMarginTop: 12 }}>
          <AdminSearchLink fileId={f.id} link={f.search_link ?? null} sharedAt={f.search_link_shared_at ?? null} clientName={clientFirst} rent={f.journey === "rent"} />
        </div>
      )}

      {["buy", "rent"].includes(f.journey) && (
        <div className="card" id="tours" style={{ scrollMarginTop: 12 }}>
          <h2>Home tours</h2>
          {needsTour && (
            <div style={{ background: "var(--brass-soft, #fbf3e0)", border: "1px solid var(--brass)", borderRadius: 10, padding: "10px 12px", margin: "8px 0" }}>
              <b>No tour block booked yet.</b> <span className="small">Schedule one for {clientFirst} below, or they can pick days from the link in their portal.</span>
            </div>
          )}
          <AdminTours rows={(tourRows ?? []).map((t: any) => ({ ...t, text: `${blockText(t.day, t.part)}` }))} />
          {f.status !== "lost" && f.status !== "won" && (
            <details open={needsTour} style={{ marginTop: 12 }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Schedule a tour block for {clientFirst}</summary>
              <p className="muted small">Use this when {clientFirst} gave you their availability by phone, text or in person. The block is saved as confirmed and {clientFirst} can be emailed.</p>
              <TourPicker staffFileId={f.id} token="" days={tourDays().map((iso) => ({ iso, label: dayLabel(iso) }))}
                existing={(tourRows ?? []).filter((t: any) => ["requested", "confirmed"].includes(t.status)) as any} />
            </details>
          )}
        </div>
      )}

      {sheetKind && <SheetCard fileId={f.id} kind={sheetKind} sheets={(sheetRows ?? []) as any} versions={(sheetVersions ?? []) as any} who="staff" />}

      <div className="card" id="services" style={{ scrollMarginTop: 12 }}>
        <h2>Service requests</h2>
        {(reqRows ?? []).length === 0
          ? <p className="muted">None yet. They appear here when the client taps a service, or add one below.</p>
          : <div className="stack" style={{ marginTop: 8 }}>
              {(reqRows ?? []).map((x: any) => (
                <RequestRow key={x.id} showClient={false} r={{
                  ...x, file_number: f.file_number, client: owner?.first_name ?? "", email: owner?.email ?? null, phone: owner?.phone ?? null, address: null,
                } as AdminReq} />
              ))}
            </div>}
        {["staff", "admin"].includes(me.role) && <AdminNewRequest fileId={f.id} clientName={owner?.first_name && owner.first_name !== "Friend" ? owner.first_name : "the client"} />}
      </div>

      {f.journey === "sell" && (
        <div className="card" id="offers" style={{ scrollMarginTop: 12 }}>
          <AdminOffers fileId={f.id} offers={offers} clientName={owner?.first_name && owner.first_name !== "Friend" ? owner.first_name : "the client"} />
        </div>
      )}

      <div className="card" id="documents" style={{ scrollMarginTop: 12 }}>
        <AdminDocuments
          fileId={f.id}
          folders={J.folders.map((x: any) => x[0]).filter((x: string) => x !== "Offers")}
          quick={["sell", "listing"].includes(f.journey) ? ["CMA letter", "CMA", "Tax record"] : []}
          docs={(docs.data ?? []) as any}
          canText={!!(owner?.sms_consent && owner?.phone)}
          clientName={owner?.first_name && owner.first_name !== "Friend" ? owner.first_name : "the client"}
        />
      </div>

      <details className="card" id="intake" style={{ scrollMarginTop: 12 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Intake answers</summary>
        <dl className="kv">
          {facts.map((x) => <Fragment key={x.label}><dt>{x.label}</dt><dd>{x.display}</dd></Fragment>)}
        </dl>
      </details>

      <details className="card" id="activity" style={{ scrollMarginTop: 12 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Activity</summary>
        <ul className="tasks" style={{ marginTop: 8 }}>
          {(events.data ?? []).map((e: any, i: number) => (
            <li key={i}>
              <label>
                <span className="muted small">
                  {new Date(e.created_at).toLocaleString(undefined, {
                    month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  {" · "}{e.actor_kind}
                </span>
                <br />{e.type}
              </label>
            </li>
          ))}
        </ul>
      </details>

      <div className="card" id="tasks" style={{ scrollMarginTop: 12 }}>
        <h2>Tasks</h2>
        <ul className="tasks">
          {(tasks.data ?? []).map((t: any) => (
            <li key={t.id} className={t.completed_at ? "checked" : ""}><label>{t.label}</label></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
