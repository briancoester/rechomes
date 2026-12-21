import { Fragment } from "react";
import JumpNav from "@/components/JumpNav";
import BackToTop from "@/components/BackToTop";
import { signTour } from "@/lib/tourToken";
import { isTourJourney, LAST_BUTTON_STAGE } from "@/lib/tourStages";
import { blockText } from "@/lib/tourText";
import { displayPhone } from "@/lib/phone";
import { joinList } from "@/lib/summary";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { journey, fileTitle, money, hasValue, JOURNEYS } from "@/lib/framework";
import Thread from "@/components/Thread";
import Documents from "@/components/Documents";
import Appointments from "@/components/Appointments";
import Tasks from "@/components/Tasks";
import CheckinForm from "@/components/CheckinForm";
import ServiceRequests from "@/components/ServiceRequests";
import type { Req } from "@/lib/services";
import { CHECKIN_STATUS } from "@/lib/checkinStatus";

export const dynamic = "force-dynamic";

export default async function FilePage({ params }: { params: { id: string } }) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  // One round trip each, all RLS-filtered.
  const [{ data: file }, { data: messages }, { data: docs }, { data: tasks }, { data: report }, { data: assignment }, { data: appts }] =
    await Promise.all([
      supabase.from("files").select("*").eq("id", params.id).single(),
      supabase.from("messages").select("id, author_kind, body").eq("file_id", params.id).order("created_at"),
      supabase.from("documents").select("id, folder, name, storage_path, created_at")
        .eq("file_id", params.id).is("deleted_at", null).order("created_at"),
      supabase.from("tasks").select("id, label, completed_at").eq("file_id", params.id).order("created_at"),
      supabase.from("reports").select("low_value, high_value, narrative, delivered_at")
        .eq("file_id", params.id).not("delivered_at", "is", null)
        .order("delivered_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("assignments").select("role, profiles:professional_id (first_name, last_name, phone, email)")
        .eq("file_id", params.id).is("released_at", null).eq("is_primary", true).maybeSingle(),
      supabase.from("appointments")
        .select("id, title, kind, starts_at, ends_at, location, details, status, client_confirmed_at")
        .eq("file_id", params.id).neq("status", "cancelled").order("starts_at"),
    ]);

  if (!file) notFound();
  const { data: reqs } = await supabase.from("service_requests")
    .select("id, service, note, status, quote_amount, quote_note, created_at, file_id")
    .eq("file_id", params.id).order("created_at", { ascending: false });

  // Renders under the version this file was opened with, not whatever shipped since.
  const J = JOURNEYS[file.journey] ?? journey(file.journey);
  const d = file.data ?? {};
  const stage = Math.min(file.stage_index, J.stages.length - 1);
  const left = J.steps.length - file.steps_done;
  const openTask = (tasks ?? []).find((t: any) => !t.completed_at);
  const houseNumber = String(d.street ?? "").match(/^\s*(\d+[A-Za-z]?)/)?.[1];
  const street = houseNumber ? String(d.street).replace(/^\s*\d+[A-Za-z]?\s*/, "") : d.street ?? "";
  const pro: any = assignment?.profiles;
  const tourable = isTourJourney(file.journey) && file.status !== "lost" && file.status !== "won" && file.stage_index <= LAST_BUTTON_STAGE;
  const { data: blocksRaw } = tourable
    ? await supabase.from("tour_blocks").select("id, day, part, status").eq("file_id", params.id).in("status", ["requested", "confirmed"]).order("day", { ascending: true }).limit(10)
    : { data: [] as any[] };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const upcoming = (blocksRaw ?? []).filter((t: any) => t.day >= today);
  const tourUrl = `/tours/${signTour(file.id)}`;
  const has = (folder: string) => (docs ?? []).some((x: any) => x.folder === folder);
  const rentJ = file.journey === "rent";
  const getReady: { label: string; note: string; done: boolean }[] = !tourable ? [] : rentJ ? [
    { label: "Review rentals and pick the ones to see", note: "Your agent sends matches. Tell us which you want to tour.", done: false },
    { label: "Get your documents ready", note: "ID and proof of income speed up every application.", done: has("ID") && has("Proof of income") },
  ] : [
    { label: "Review homes for sale and pick the ones to see", note: "Your agent sends matches. Tell us which you want to tour.", done: false },
    { label: "Sign your buyer agent agreement", note: "A few days before your first showing, or that day.", done: has("Buyer agreement") },
    { label: "Talk to a lender about pre-approval", note: "Usually takes a few days to a few weeks. It won't hold up scheduling.", done: has("Pre-approval letter") },
  ];

  const unconfirmed = (appts ?? []).find(
    (a: any) => !a.client_confirmed_at && a.status === "scheduled" && new Date(a.starts_at) >= new Date()
  );

  const nextStep = unconfirmed
    ? { text: `Confirm your ${unconfirmed.title.toLowerCase()} on ` +
              `${new Date(unconfirmed.starts_at).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}.`,
        href: null, label: null }
    : left > 0
      ? { text: `Finish your profile — ${left} short screen${left > 1 ? "s" : ""} left. The more your agent knows, the better the first call goes.`,
          href: `/start/${file.journey}?file=${file.id}`, label: "Continue" }
      : tourable && !upcoming.length
      ? { text: `Your profile is in. Next, block time to tour ${rentJ ? "rentals" : "homes"} with your ${rentJ ? "agent" : "agent"}. You can see up to 10 in a day, listed by any agent. The steps below happen alongside, not before.`,
          href: tourUrl, label: "Schedule a tour block" }
      : tourable && upcoming.length
      ? { text: `Your tour block is set: ${blockText(upcoming[0].day, upcoming[0].part)}${upcoming[0].status === "requested" ? " (your agent will confirm)" : ""}. Meanwhile, finish the steps below.`,
          href: null, label: null }
      : !(docs ?? []).length
      ? { text: "Add your first document. Files move faster when paperwork is in before it's asked for.", href: null, label: null }
      : openTask
      ? { text: openTask.label, href: null, label: null }
      : { text: "You're up to date. Your team will post here with the next move.", href: null, label: null };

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
        <>
          <div className="plate" role="img" aria-label={String(d.street)}>
            {houseNumber && <div className="num">{houseNumber}</div>}
            <div className="street">{street}{d.unit ? `, ${d.unit}` : ""}</div>
            <div className="city">{d.city}{d.state ? `, ${d.state}` : ""} {d.zip}</div>
          </div>
          <p className="muted small" style={{ marginTop: -4 }}>{file.file_number} · {J.label}</p>
        </>
      ) : (
        <div className="card">
          <span className="n muted small">{file.file_number}</span>
          <h1 style={{ marginTop: 4 }}>{fileTitle(file)}</h1>
          <p className="muted">{J.sub}</p>
        </div>
      )}

      <div className="card" style={{ borderColor: "var(--harbor)", borderWidth: 2 }}>
        <span className={`status ${nextStep.href ? "" : "done"}`}>Your next step</span>
        <p style={{ marginTop: 8, fontSize: "1.05rem" }}>{nextStep.text}</p>
        {nextStep.href && (
          <Link className="btn" href={nextStep.href} style={{ marginTop: 12 }}>{nextStep.label}</Link>
        )}
      </div>

      <JumpNav items={[
        { id: "messages", label: "Messages" },
        { id: "documents", label: "Documents" },
        { id: "tasks", label: "To-do" },
        { id: "progress", label: "Progress" },
        ...(tourable ? [{ id: "tours", label: "Home tours" }] : []),
        { id: "appointments", label: "Appointments" },
        ...(file.owner_id === user.id ? [{ id: "services", label: "Request a service" }] : []),
        { id: "team", label: file.journey === "finance" ? "Loan officer" : "Your agent" },
        { id: "answers", label: "What you told us" },
      ]} />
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

      {report && (
        <div className="card">
          <span className="status done">
            {file.journey === "listing" ? "Rent analysis ready" : "Value report ready"}
          </span>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="card"><b style={{ fontSize: "1.4rem" }}>{money(report.low_value)}</b>
              <div className="muted small">{file.journey === "listing" ? "Conservative rent" : "As-is today"}</div></div>
            <div className="card" style={{ borderColor: "var(--brass)" }}>
              <b style={{ fontSize: "1.4rem" }}>{money(report.high_value)}</b>
              <div className="muted small">{file.journey === "listing" ? "Target rent" : "After recommended repairs"}</div></div>
          </div>
          {report.narrative && <p className="small" style={{ marginTop: 12 }}>{report.narrative}</p>}
          <p className="disclaim">
            An agent&apos;s opinion of value based on comparable {file.journey === "listing" ? "rents" : "sales"}. Not a licensed appraisal.
          </p>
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
          <Link className="btn" href={tourUrl} style={{ marginTop: 12 }}>{upcoming.length ? "Add or change tour blocks" : "Schedule a tour block"}</Link>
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

      <div className="card" id="appointments" style={{ scrollMarginTop: 12 }}><Appointments appts={(appts ?? []) as any} /></div>

      <div className="card" id="messages" style={{ scrollMarginTop: 12 }}><Thread fileId={file.id} messages={messages ?? []} /></div>

      <div className="card" id="progress" style={{ scrollMarginTop: 12 }}>
        <h2>Where you are</h2>
        <ol className="miles">
          {J.stages.map(([title, desc], n) => (
            <li key={title} className={n < stage ? "done" : n === stage ? "now" : ""}>
              <div><b>{title}</b><span>{desc}</span></div>
            </li>
          ))}
        </ol>
      </div>

      <div className="card" id="documents" style={{ scrollMarginTop: 12 }}>
        <Documents fileId={file.id} folders={J.folders} docs={docs ?? []} />
      </div>

      <div className="card" id="tasks" style={{ scrollMarginTop: 12 }}><Tasks tasks={(tasks ?? []) as any} /></div>

      {file.owner_id === user.id && (
        <div className="card"><ServiceRequests fileId={file.id} requests={(reqs ?? []) as Req[]} /></div>
      )}

      <div className="card" id="team" style={{ scrollMarginTop: 12 }}>
        <h2>Your {file.journey === "finance" ? "loan officer" : "agent"}</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          {pro
            ? `${pro.first_name} ${pro.last_name ?? ""} · ${displayPhone(pro.phone)} · ${pro.email ?? ""}`
            : "Being assigned now. We'll reach out with the introduction, usually the same business day."}
        </p>
      </div>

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
