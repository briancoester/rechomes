"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Pro = { id: string; first_name: string; last_name: string | null; role: string; company?: string | null };

export default function AdminFilePanel({
  fileId, stages, stageIndex, journeyKey, pros, status, snoozedUntil, fileNumber, canDelete,
}: {
  fileId: string; stages: [string, string][]; stageIndex: number; journeyKey: string;
  pros: Pro[];
  status: string; snoozedUntil: string | null; fileNumber: string; canDelete: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const [stage, setStage] = useState(status === "lost" ? "lost" : String(stageIndex));
  const [task, setTask] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [confirmDel, setConfirmDel] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [assignee, setAssignee] = useState("");
  const [assignRole, setAssignRole] = useState(journeyKey === "buy" || journeyKey === "finance" ? "loan_officer" : "agent");
  const [lo, setLo] = useState({ firstName: "", lastName: "", email: "", phone: "", company: "", nmls: "" });
  const [loOpen, setLoOpen] = useState(false);
  const [rep, setRep] = useState({ low: "", high: "", narrative: "" });

  async function addLoanOfficer() {
    setBusy("lo"); setErr("");
    const res = await fetch("/api/admin/loan-officer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lo) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(""); return setErr(j.error ?? "Couldn't add the loan officer."); }
    setBusy("");
    setLo({ firstName: "", lastName: "", email: "", phone: "", company: "", nmls: "" });
    await act("assign", { professionalId: j.id, role: "loan_officer" }, "assign");
  }

  async function act(action: string, payload: any, tag: string) {
    setBusy(tag); setErr("");
    const res = await fetch("/api/admin/file", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, action, payload }),
    });
    setBusy("");
    if (!res.ok) { setErr((await res.json()).error ?? "That didn't go through."); return false; }
    router.refresh();
    return true;
  }

  async function post(url: string, body: any, tag: string, method = "POST") {
    setBusy(tag); setErr("");
    const res = await fetch(url, {
      method, headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy("");
    if (!res.ok) { setErr((await res.json()).error ?? "That didn't go through."); return false; }
    router.refresh();
    return true;
  }

  const isRent = journeyKey === "listing";

  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}

      <div className="card" id="stage" style={{ scrollMarginTop: 12 }}>
        <h2>Stage</h2>
        <p className="muted small">Moving the stage posts an update in their thread. Choose Lost Client to close the file out.</p>
        <select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage">
          {stages.map((s, i) => <option key={s[0]} value={i}>{i + 1}. {s[0]}</option>)}
          <option value="lost">Lost Client</option>
        </select>
        {stage === "lost" && (
          <label className="f">Why was it lost? <span className="hint">Optional. Goes in the office alert, never to the client.</span>
            <textarea value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="Went with another agent, stopped responding, not buying anymore" />
          </label>
        )}
        <div className="actions" style={{ marginTop: 10 }}>
          {stage === "lost" ? (
            <button className="btn" disabled={status === "lost" || busy === "lost"}
              onClick={() => act("lost", { reason: lostReason }, "lost")}>
              {status === "lost" ? "Already marked Lost Client" : busy === "lost" ? "Saving…" : "Mark as Lost Client"}
            </button>
          ) : (
            <button className="btn ghost" disabled={(Number(stage) === stageIndex && status !== "lost") || busy === "stage"}
              onClick={async () => {
                if (status === "lost" && !(await act("reopen", {}, "stage"))) return;
                if (Number(stage) !== stageIndex) await act("stage", { stageIndex: Number(stage) }, "stage");
              }}>
              {busy === "stage" ? "Updating…" : status === "lost" ? "Reopen at this stage" : "Update stage"}
            </button>
          )}
        </div>
      </div>

      <div className="card" id="status" style={{ scrollMarginTop: 12 }}>
        <h2>File status</h2>
        <p className="muted small">
          {status === "lost" ? "This file is marked Lost Client."
            : status === "dormant" && snoozedUntil
              ? `Snoozed until ${new Date(snoozedUntil).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}. We'll email the client and solutions@rec.homes then.`
              : "Active. Snooze it if the client needs time. After 90 days we email them and the office to re-engage."}
        </p>
        <div className="actions" style={{ marginTop: 10, flexWrap: "wrap" }}>
          {status === "active" && (
            <button className="btn ghost" disabled={busy === "snooze"} onClick={() => act("snooze", {}, "snooze")}>
              {busy === "snooze" ? "Snoozing…" : "Snooze 90 days"}
            </button>
          )}
          {status !== "active" && (
            <button className="btn ghost" disabled={busy === "reopen"} onClick={() => act("reopen", {}, "reopen")}>
              {busy === "reopen" ? "Reopening…" : "Reopen file"}
            </button>
          )}
        </div>
        {canDelete && (
          <div style={{ marginTop: 18, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            {!delOpen ? (
              <button className="linkbtn" style={{ color: "var(--warn)", paddingLeft: 0 }} onClick={() => setDelOpen(true)}>Delete this file…</button>
            ) : (
              <>
                <p className="small" style={{ color: "var(--warn)" }}>
                  This permanently deletes {fileNumber} with its documents, messages, notes and tasks. It can&apos;t be undone.
                  To keep the client on record, use Lost Client instead.
                </p>
                <label className="f">Type {fileNumber} to confirm
                  <input value={confirmDel} onChange={(e) => setConfirmDel(e.target.value)} autoComplete="off" /></label>
                <div className="actions" style={{ marginTop: 10 }}>
                  <button className="btn ghost sm" onClick={() => { setDelOpen(false); setConfirmDel(""); }}>Cancel</button>
                  <button className="btn sm" style={{ background: "#B33A3A" }}
                    disabled={confirmDel.trim().toUpperCase() !== fileNumber.toUpperCase() || busy === "delete"}
                    onClick={async () => { if (await act("delete", { confirm: confirmDel }, "delete")) router.push("/admin"); }}>
                    {busy === "delete" ? "Deleting…" : "Delete forever"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="card" id="assign" style={{ scrollMarginTop: 12 }}>
        <h2>Assign</h2>
        <div className="row">
          <label className="f">Who
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Choose a person</option>
              {pros.filter((p) => assignRole === "loan_officer" ? p.role === "loan_officer" : assignRole === "agent" ? p.role !== "loan_officer" : true).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name ?? ""} ({p.role === "loan_officer" && p.company ? p.company : p.role.replace("_", " ")})
                </option>
              ))}
            </select></label>
          <label className="f">As
            <select value={assignRole} onChange={(e) => { setAssignRole(e.target.value); setAssignee(""); }}>
              <option value="agent">Agent</option>
              <option value="loan_officer">Loan officer</option>
              <option value="title">Title</option>
              <option value="inspector">Inspector</option>
            </select></label>
        </div>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn ghost" disabled={!assignee || busy === "assign"}
            onClick={() => act("assign", { professionalId: assignee, role: assignRole }, "assign")}>
            {busy === "assign" ? "Assigning…" : "Assign and introduce"}
          </button>
        </div>
        {assignRole === "loan_officer" && (
          <details open={loOpen} onToggle={(e) => setLoOpen((e.target as HTMLDetailsElement).open)} style={{ marginTop: 12 }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>+ Add a new loan officer</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              <div className="row">
                <label className="f">First name<input value={lo.firstName} onChange={(e) => setLo({ ...lo, firstName: e.target.value })} /></label>
                <label className="f">Last name<input value={lo.lastName} onChange={(e) => setLo({ ...lo, lastName: e.target.value })} /></label>
              </div>
              <label className="f">Email<input type="email" value={lo.email} onChange={(e) => setLo({ ...lo, email: e.target.value })} /></label>
              <div className="row">
                <label className="f">Phone<input inputMode="tel" value={lo.phone} onChange={(e) => setLo({ ...lo, phone: e.target.value })} /></label>
                <label className="f">NMLS # <span className="hint">optional</span><input value={lo.nmls} onChange={(e) => setLo({ ...lo, nmls: e.target.value })} /></label>
              </div>
              <label className="f">Lender / company<input value={lo.company} onChange={(e) => setLo({ ...lo, company: e.target.value })} /></label>
              <div className="actions">
                <button type="button" className="btn" disabled={busy === "lo" || !lo.firstName.trim() || !lo.email.trim()} onClick={addLoanOfficer}>
                  {busy === "lo" ? "Adding…" : "Add and assign to this file"}
                </button>
              </div>
            </div>
          </details>
        )}
      </div>

      <div className="card" id="addtask" style={{ scrollMarginTop: 12 }}>
        <h2>Add a task for them</h2>
        <input value={task} onChange={(e) => setTask(e.target.value)}
          placeholder="Upload your mortgage statement" />
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn ghost" disabled={!task.trim() || busy === "task"}
            onClick={async () => { if (await act("task", { label: task }, "task")) setTask(""); }}>
            {busy === "task" ? "Adding…" : "Add task"}
          </button>
        </div>
      </div>

      {["sell", "listing"].includes(journeyKey) && (
      <div className="card" id="report" style={{ scrollMarginTop: 12 }}>
        <h2>Publish {isRent ? "a rent analysis" : "a value report"}</h2>
        <p className="muted small">
          Your numbers, from your comps. Publishing shows them to the client and advances the stage.
        </p>
        <div className="row">
          <label className="f">{isRent ? "Conservative rent" : "As-is"}
            <input value={rep.low} onChange={(e) => setRep({ ...rep, low: e.target.value })} placeholder="385000" /></label>
          <label className="f">{isRent ? "Target rent" : "As-repaired"}
            <input value={rep.high} onChange={(e) => setRep({ ...rep, high: e.target.value })} placeholder="445000" /></label>
        </div>
        <label className="f">What the client should understand about it
          <textarea value={rep.narrative} onChange={(e) => setRep({ ...rep, narrative: e.target.value })}
            placeholder="Based on four sales within a half mile in the last six months." /></label>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn" disabled={(!rep.low && !rep.high) || busy === "report"}
            onClick={async () => {
              const ok = await act("report",
                { kind: isRent ? "rent_analysis" : "cma", ...rep }, "report");
              if (ok) setRep({ low: "", high: "", narrative: "" });
            }}>
            {busy === "report" ? "Publishing…" : "Publish to client"}
          </button>
        </div>
        <p className="disclaim">
          Published as an agent&apos;s opinion of value based on comparable {isRent ? "rents" : "sales"},
          recorded against your name. Not an appraisal.
        </p>
      </div>
      )}
    </>
  );
}
