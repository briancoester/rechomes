import { Fragment } from "react";
import JumpNav from "@/components/JumpNav";
import BackToTop from "@/components/BackToTop";
import { signTour } from "@/lib/tourToken";
import { isTourJourney, LAST_BUTTON_STAGE } from "@/lib/tourStages";
import { blockText } from "@/lib/tourText";
import { nextStepFor } from "@/lib/nextStep";
import StageTracker from "@/components/StageTracker";
import { addressLines } from "@/lib/address";
import { displayPhone } from "@/lib/phone";
import { joinList } from "@/lib/summary";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { authorNames } from "@/lib/authors";
import ClientOffers, { type ClientOffer } from "@/components/ClientOffers";
import { journey, fileTitle, money, hasValue, JOURNEYS } from "@/lib/framework";
import Thread from "@/components/Thread";
import Documents from "@/components/Documents";
import Tasks from "@/components/Tasks";
import CheckinForm from "@/components/CheckinForm";
import ServiceRequests from "@/components/ServiceRequests";
import type { Req } from "@/lib/services";
import { CHECKIN_STATUS } from "@/lib/checkinStatus";
import SheetCard from "@/components/SheetCard";
import { sheetKindFor } from "@/lib/calc/kinds";

export const dynamic = "force-dynamic";

export default async function FilePage({ params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  // One round trip each, all RLS-filtered.
  const [{ data: file }, { data: messages }, { data: docs }, { data: tasks }, { data: report }, { data: assignment }] =
    await Promise.all([
      supabase.from("files").select("*").eq("id", params.id).single(),
      supabase.from("messages").select("id, author_id, author_kind, body, created_at").eq("file_id", params.id).order("created_at"),
      supabase.from("documents").select("id, folder, name, storage_path, created_at")
        .eq("file_id", params.id).is("deleted_at", null).order("created_at"),
      supabase.from("tasks").select("id, label, completed_at").eq("file_id", params.id).order("created_at"),
      supabase.from("reports").select("low_value, high_value, recommended_value, narrative, delivered_at")
        .eq("file_id", params.id).not("delivered_at", "is", null)
        .order("delivered_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("assignments").select("role, profiles:professional_id (first_name, last_name, phone, email, company, license_number)")
        .eq("file_id", params.id).is("released_at", null).order("assigned_at" as any, { ascending: true }),
    ]);

  if (!file) notFound();
  const sheetKind = sheetKindFor(file.journey);
  const { data: sheetRows } = sheetKind ? await supabase.from("calc_sheets").select("id, name, summary, updated_at").eq("file_id", params.id).eq("kind", sheetKind).is("deleted_at", null).order("updated_at", { ascending: false }) : { data: [] as any[] };
  const { data: sheetVersions } = sheetKind ? await supabase.from("calc_sheet_versions").select("id, sheet_id, version_no, name, summary, note, saved_by_name, saved_at").eq("file_id", params.id).eq("kind", sheetKind).order("version_no", { ascending: false }) : { data: [] as any[] };
  const { data: reqs } = await supabase.from("service_requests")
    .select("id, service, note, status, quote_amount, quote_note, created_at, file_id")
    .eq("file_id", params.id).order("created_at", { ascending: false });

  // Renders under the version this file was opened with, not whatever shipped since.
  const J = JOURNEYS[file.journey] ?? journey(file.journey);
  const d = file.data ?? {};
  const stage = Math.min(file.stage_index, J.stages.length - 1);
  const left = J.steps.length - file.steps_done;
  const openTask = (tasks ?? []).find((t: any) => !t.completed_at);
  const { data: tRows } = file.journey === "listing" ? await supabase.from("tenants").select("id, name, email, phone, is_primary").eq("file_id", params.id).is("deleted_at", null).order("created_at") : { data: [] as any[] };
  const tenantRows: any[] = tRows ?? [];
  const { data: lease } = file.journey === "listing" ? await supabase.from("lease_terms").select("*").eq("file_id", params.id).maybeSingle() : { data: null as any };
  const dateOnly = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const team: any[] = (assignment as any[] | null) ?? [];
  const pro: any = (team.find((a) => a.role === "agent") ?? team.find((a) => !["loan_officer", "staff"].includes(a.role)) ?? team[0])?.profiles;
  const tourable = isTourJourney(file.journey) && file.status !== "lost" && file.status !== "won" && file.stage_index <= LAST_BUTTON_STAGE;
  const { data: blocksRaw } = tourable
    ? await supabase.from("tour_blocks").select("id, day, part, status").eq("file_id", params.id).in("status", ["requested", "confirmed"]).order("day", { ascending: true }).limit(10)
    : { data: [] as any[] };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const upcoming = (blocksRaw ?? []).filter((t: any) => t.day >= today);
  const tourUrl = `/tours/${signTour(file.id)}?back=${encodeURIComponent(`/file/${file.id}`)}`;
  const has = (folder: string) => (docs ?? []).some((x: any) => x.folder === folder);
  const rentJ = file.journey === "rent";
  const getReady: { label: string; note: string; done: boolean }[] = !tourable ? [] : rentJ ? [
    { label: "Review rentals and pick the ones to see", note: "Your agent sends matches. Tell us which you want to tour.", done: false },
    { label: "Get your documents ready", note: "Proof of income speeds up every application.", done: has("Proof of income") },
  ] : [
    { label: "Review homes for sale and pick the ones to see", note: "Your agent sends matches. Tell us which you want to tour.", done: false },
    { label: "Sign your buyer agent agreement", note: "A few days before your first showing, or that day.", done: has("Buyer agreement") },
    { label: "Talk to a lender about pre-approval", note: "Usually takes a few days to a few weeks. It won't hold up scheduling.", done: has("Pre-approval letter") },
  ];

  const nextStep = nextStepFor({
    fileId: file.id, journey: file.journey, status: file.status, snoozedUntil: file.snoozed_until, stageIndex: file.stage_index,
    stepsLeft: Math.max(0, left), tourable, tourUrl, upcomingBlock: upcoming[0] ?? null,
    hasReport: !!report, docCount: (docs ?? []).length, openTask: openTask?.label ?? null,
  });
  const opened = new Date(file.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

  const msgNames = await authorNames((messages ?? []).filter((m: any) => m.author_kind === "professional").map((m: any) => m.author_id));
  const threadMsgs = (messages ?? []).map((m: any) => ({ id: m.id, author_kind: m.author_kind, body: m.body, created_at: m.created_at, name: msgNames.get(m.author_id) || undefined }));

  // Offers are staff-only in the database (internal notes live there), so the seller's view is built here
  // from the safe columns, after the file itself passed the owner's own access check above.
  let clientOffers: ClientOffer[] = [];
  if (file.journey === "sell") {
    const adm = supabaseAdmin();
    const [{ data: os }, { data: od }] = await Promise.all([
      adm.from("offers").select("id, received_on, buyer_name, buyer_agent, amount, financing, emd, emd_due_days, closing_date, inspection_days, financing_days, appraisal_contingency, sale_contingency, seller_concessions, expires_at, status")
        .eq("file_id", file.id).is("deleted_at", null).order("received_on", { ascending: false }).order("created_at", { ascending: false }),
      adm.from("documents").select("id, name, offer_id").eq("file_id", file.id).is("deleted_at", null).not("offer_id", "is", null).order("created_at"),
    ]);
    clientOffers = (os ?? []).map((o: any) => ({ ...o, docs: (od ?? []).filter((d: any) => d.offer_id === o.id).map((d: any) => ({ id: d.id, name: d.name })) }));
  }

  const facts = J.steps.flatMap((s) =>
    s.fields.filter((f) => hasValue(d[f.k])).map((f) => {
      const v = d[f.k];
      const display = Array.isArray(v)
        ? joinList(v)
        : v && typeof v === "object"
        ? Object.entries(v).map(([k, val]) => `${k}: ${val}`).join(" · ")
        : f.t === "money" ? money(v) || String(v) : String(v);
      return { label: f.l.replace(/\?$/, ""), display };
    })
  );

  return (
    <div className="stack">
      <Link className="linkbtn" href="/portal" style={{ paddingLeft: 0 }}>← All files</Link>

      {d.street ? (
        (() => {
          const ad = addressLines(d);
          return (
            <div className="card">
              <h1 style={{ margin: 0 }}>{ad.line1}</h1>
              {ad.line2 && <p className="muted" style={{ margin: "4px 0 0", fontSize: "1.05rem" }}>{ad.line2}</p>}
              <p className="muted small" style={{ margin: "10px 0 0" }}>{file.file_number} · {J.label} · Opened {opened}</p>
            </div>
          );
        })()
      ) : (
        <div className="card">
          <span className="n muted small">{file.file_number}</span>
          <h1 style={{ marginTop: 4 }}>{fileTitle(file)}</h1>
          <p className="muted">{J.sub}</p>
        </div>
      )}

      <JumpNav items={[
        ...(sheetKind ? [{ id: "numbers", label: sheetKind === "seller" ? "Net sheet" : "Acquisition sheet" }] : []),
        { id: "messages", label: "Messages" },
        { id: "team", label: "Your team" },
        ...(clientOffers.length ? [{ id: "offers", label: "Offers" }] : []),
        { id: "documents", label: "Documents" },
        { id: "tasks", label: "To-do" },
        { id: "progress", label: "Progress" },
        ...(file.search_link ? [{ id: "search", label: "Your search" }] : []),
        ...(tourable ? [{ id: "tours", label: "Home tours" }] : []),
        ...(file.journey === "listing" && (tenantRows.length > 0 || lease) ? [{ id: "tenant", label: "Tenant and lease" }] : []),
        ...(file.owner_id === user.id ? [{ id: "services", label: "Request a service" }] : []),
        { id: "answers", label: "What you told us" },
      ]} />

      <div id="progress" style={{ scrollMarginTop: 12 }}><StageTracker stages={J.stages as [string, string][]} index={stage} lost={file.status === "lost"} /></div>

      <div className="card" style={{ borderColor: "var(--harbor)", borderWidth: 2 }}>
        <span className={`status ${nextStep.href ? "" : "done"}`}>Your next step</span>
        <p style={{ marginTop: 8, fontSize: "1.05rem" }}>{nextStep.text}</p>
        <div className="actions" style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
          {nextStep.href && nextStep.label && <Link className="btn" href={nextStep.href}>{nextStep.label}</Link>}
          {tourable && nextStep.href !== tourUrl && <Link className="btn ghost" href={tourUrl}>Schedule a tour block</Link>}
          <a className="btn ghost" href="#messages">Send a message</a>
        </div>
      </div>


      {sheetKind && <SheetCard fileId={file.id} kind={sheetKind} sheets={(sheetRows ?? []) as any} versions={(sheetVersions ?? []) as any} who="client" />}

      <div className="card" id="messages" style={{ scrollMarginTop: 12 }}><Thread fileId={file.id} messages={threadMsgs} /></div>

      <div className="card" id="team" style={{ scrollMarginTop: 12 }}>
        <h2>Your team</h2>
        {(() => {
          const show = (a: any, title: string) => {
            const p = a?.profiles;
            return (
              <div style={{ marginTop: 10 }} key={title}>
                <div className="muted small" style={{ textTransform: "uppercase", letterSpacing: ".05em", fontWeight: 700 }}>{title}</div>
                {p ? (
                  <p style={{ margin: "2px 0 0" }}>
                    <b>{[p.first_name, p.last_name].filter(Boolean).join(" ")}</b>{p.company ? ` · ${p.company}` : ""}{a.role === "loan_officer" && p.license_number ? ` · NMLS ${p.license_number}` : ""}
                    <br /><span className="muted">{[p.phone ? displayPhone(p.phone) : "", p.email ?? ""].filter(Boolean).join(" · ")}</span>
                  </p>
                ) : <p className="muted" style={{ margin: "2px 0 0" }}>Being assigned now. We'll reach out with the introduction, usually the same business day.</p>}
              </div>
            );
          };
          const agentA = team.find((a) => a.role === "agent") ?? team.find((a) => !["loan_officer", "staff"].includes(a.role));
          const loA = team.find((a) => a.role === "loan_officer");
          const others = team.filter((a) => a !== agentA && a !== loA);
          return (
            <>
              {file.journey !== "finance" && show(agentA, "Your agent")}
              {(file.journey === "buy" || file.journey === "finance" || (loA && !["listing", "rent"].includes(file.journey))) && show(loA, "Your loan officer")}
              {team.find((a) => a.role === "staff") && show(team.find((a) => a.role === "staff"), "Your client coordinator")}
              {others.filter((a) => a.role !== "staff").map((a, i) => show(a, String(a.role).replace("_", " ") + (i ? ` ${i + 1}` : "")))}
            </>
          );
        })()}
      </div>

      <BackToTop />

      {file.status !== "lost" && (
        <details className="card" open={file.status === "dormant"}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{file.status === "dormant" ? "Your file is paused" : "Update where things stand"}</summary>
          <div style={{ marginTop: 12 }}>
            <CheckinForm fileId={file.id} goal={J.label.toLowerCase()} status={file.status} snoozedUntil={file.snoozed_until ?? null}
              lastCheckin={file.last_checkin_status && file.last_checkin_at ? `${CHECKIN_STATUS[file.last_checkin_status] ?? ""} (${new Date(file.last_checkin_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })})` : null} />
          </div>
        </details>
      )}

      {report && ["sell", "listing"].includes(file.journey) && (
        <div className="card" id="report" style={{ scrollMarginTop: 12 }}>
          <span className="status done">
            {file.journey === "listing" ? "Comparable rental analysis ready" : "Value report ready"}
          </span>
          {file.journey === "listing" && report.recommended_value != null && (
            <div className="card" style={{ marginTop: 14, borderColor: "var(--brass)" }}>
              <b style={{ fontSize: "1.8rem" }}>{money(report.recommended_value)}<span className="muted small"> / month</span></b>
              <div className="muted small">Recommended monthly rent</div>
            </div>
          )}
          <div className="row" style={{ marginTop: 14 }}>
            <div className="card"><b style={{ fontSize: "1.4rem" }}>{money(report.low_value)}</b>
              <div className="muted small">{file.journey === "listing" ? "Low monthly rent" : "As-is today"}</div></div>
            <div className="card" style={{ borderColor: "var(--brass)" }}>
              <b style={{ fontSize: "1.4rem" }}>{money(report.high_value)}</b>
              <div className="muted small">{file.journey === "listing" ? "High monthly rent" : "After recommended repairs"}</div></div>
          </div>
          {report.narrative && <p className="small" style={{ marginTop: 12 }}>{report.narrative}</p>}
          <p className="disclaim">
            An agent&apos;s opinion based on comparable {file.journey === "listing" ? "rentals" : "sales"}. Not a licensed appraisal.
          </p>
        </div>
      )}

      {file.journey === "listing" && (tenantRows.length > 0 || lease) && (
        <div className="card" id="tenant" style={{ scrollMarginTop: 12 }}>
          <h2>Your tenant and lease</h2>
          {tenantRows.map((x: any) => (
            <p key={x.id} style={{ margin: "8px 0 0" }}><b>{x.name}</b>{x.is_primary && tenantRows.length > 1 ? " · primary" : ""}<br />
              <span className="muted">{[x.phone ? displayPhone(x.phone) : "", x.email ?? ""].filter(Boolean).join(" · ")}</span></p>
          ))}
          {lease && (
            <dl className="kv" style={{ marginTop: 12 }}>
              {lease.monthly_rent != null && <><dt>Monthly rent</dt><dd>{money(lease.monthly_rent)}{lease.rent_due_day ? `, due on the ${lease.rent_due_day}${[, "st", "nd", "rd"][lease.rent_due_day % 10 > 3 || [11, 12, 13].includes(lease.rent_due_day) ? 0 : lease.rent_due_day % 10] ?? "th"}` : ""}</dd></>}
              {lease.security_deposit != null && <><dt>Security deposit</dt><dd>{money(lease.security_deposit)}</dd></>}
              {lease.pet_deposit != null && <><dt>Pet deposit</dt><dd>{money(lease.pet_deposit)}</dd></>}
              {lease.lease_start && <><dt>Lease starts</dt><dd>{dateOnly(lease.lease_start)}</dd></>}
              {lease.lease_end && <><dt>Lease ends</dt><dd>{dateOnly(lease.lease_end)}</dd></>}
              {lease.renewal_date && <><dt>Renewal date</dt><dd>{dateOnly(lease.renewal_date)}</dd></>}
            </dl>
          )}
        </div>
      )}

      {file.search_link && ["buy", "rent"].includes(file.journey) && (
        <div className="card" id="search" style={{ scrollMarginTop: 12 }}>
          <h2>Your {rentJ ? "rental" : "home"} search</h2>
          <p className="muted" style={{ marginTop: 6 }}>A live search straight from the MLS, built for you. It updates on its own as new {rentJ ? "rentals" : "homes"} hit the market.</p>
          <a className="btn" href={file.search_link} target="_blank" rel="noopener noreferrer" style={{ marginTop: 12 }}>See {rentJ ? "rentals" : "homes"} now</a>
          <p className="muted small" style={{ margin: "10px 0 0" }}>Found one you like? Message your agent and we&apos;ll set up the tour.</p>
        </div>
      )}

      {tourable && (
        <div className="card" id="tours" style={{ scrollMarginTop: 12 }}>
          <h2>{rentJ ? "Rental tours" : "Home tours"}</h2>
          <p className="muted" style={{ marginTop: 6 }}>Block a day to see {rentJ ? "rentals" : "homes"}. We can tour up to 10 in a day, listed by any agent.</p>
          {upcoming.length > 0 && (
            <ul className="small" style={{ margin: "10px 0 0 18px" }}>
              {upcoming.map((t: any) => <li key={t.id}>{blockText(t.day, t.part)} <span className="tag">{t.status === "confirmed" ? "Confirmed" : "Waiting for your agent"}</span></li>)}
            </ul>
          )}
          <div className="actions" style={{ marginTop: 12 }}>
            {file.search_link && <a className="btn" href={file.search_link} target="_blank" rel="noopener noreferrer">{rentJ ? "Rentals to tour" : "Homes to tour"}</a>}
            <Link className={file.search_link ? "btn ghost" : "btn"} href={tourUrl}>{upcoming.length ? "Add or change tour blocks" : "Schedule a tour block"}</Link>
          </div>
          {getReady.length > 0 && (
            <>
              <div className="small" style={{ fontWeight: 700, marginTop: 18 }}>Getting ready, all at the same time</div>
              <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
                {getReady.map((g) => (
                  <li key={g.label} style={{ display: "flex", gap: 10, padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                    <span aria-hidden="true" style={{ color: g.done ? "var(--harbor)" : "var(--muted)", fontWeight: 700 }}>{g.done ? "✓" : "○"}</span>
                    <span><b>{g.label}</b><br /><span className="muted small">{g.note}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}


      {clientOffers.length > 0 && <div className="card" id="offers" style={{ scrollMarginTop: 12 }}><ClientOffers offers={clientOffers} /></div>}

      <div className="card" id="documents" style={{ scrollMarginTop: 12 }}>
        <Documents fileId={file.id} folders={J.folders} docs={docs ?? []} />
      </div>

      <div className="card" id="tasks" style={{ scrollMarginTop: 12 }}><Tasks tasks={(tasks ?? []) as any} /></div>

      {file.owner_id === user.id && (
        <div className="card"><ServiceRequests fileId={file.id} requests={(reqs ?? []) as Req[]} /></div>
      )}

      <details className="card" id="answers" style={{ scrollMarginTop: 12 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>What you told us</summary>
        <dl className="kv">
          {facts.map((f) => (
            <Fragment key={f.label}><dt>{f.label}</dt><dd>{f.display}</dd></Fragment>
          ))}
        </dl>
        <Link className="btn ghost" href={`/start/${file.journey}?file=${file.id}`} style={{ marginTop: 14 }}>
          Update these answers
        </Link>
      </details>
    </div>
  );
}
