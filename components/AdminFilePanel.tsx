"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Pro = { id: string; first_name: string; last_name: string | null; role: string };
type Appt = { id: string; title: string; kind: string; starts_at: string; location: string | null;
              status: string; client_confirmed_at: string | null };
type Note = { id: string; body: string; created_at: string; profiles: any };

export default function AdminFilePanel({
  fileId, stages, stageIndex, journeyKey, pros, appts, notes,
}: {
  fileId: string; stages: [string, string][]; stageIndex: number; journeyKey: string;
  pros: Pro[]; appts: Appt[]; notes: Note[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [stage, setStage] = useState(String(stageIndex));
  const [task, setTask] = useState("");
  const [assignee, setAssignee] = useState("");
  const [assignRole, setAssignRole] = useState("agent");
  const [rep, setRep] = useState({ low: "", high: "", narrative: "" });
  const [appt, setAppt] = useState({ title: "", kind: "consultation", startsAt: "", location: "", details: "" });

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

      <div className="card">
        <h2>Message {`${""}`}the client</h2>
        <p className="muted small">Goes to their thread as you, and emails them if notifications are on.</p>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Write as yourself" />
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn" disabled={!msg.trim() || busy === "msg"}
            onClick={async () => { if (await act("message", { body: msg }, "msg")) setMsg(""); }}>
            {busy === "msg" ? "Sending…" : "Send"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Internal notes</h2>
        <p className="muted small">Staff only. The client never sees these.</p>
        {notes.length > 0 && (
          <ul className="tasks">
            {notes.map((n) => (
              <li key={n.id}>
                <label>
                  <span className="muted small">
                    {n.profiles?.first_name ?? "Staff"} ·{" "}
                    {new Date(n.created_at).toLocaleString(undefined, {
                      month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                  <br />{n.body}
                </label>
              </li>
            ))}
          </ul>
        )}
        <textarea value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="What happened on the call, what to watch for" style={{ marginTop: 10 }} />
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn ghost" disabled={!note.trim() || busy === "note"}
            onClick={async () => {
              if (await post("/api/admin/notes", { fileId, body: note }, "note")) setNote("");
            }}>
            {busy === "note" ? "Saving…" : "Add note"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Appointments</h2>
        {appts.length > 0 && (
          <ul className="tasks">
            {appts.map((a) => (
              <li key={a.id} className={a.status === "cancelled" || a.status === "completed" ? "checked" : ""}>
                <label>
                  <b>{a.title}</b>
                  <br />
                  <span className="muted small">
                    {new Date(a.starts_at).toLocaleString(undefined, {
                      weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                    {a.location ? ` · ${a.location}` : ""}
                    {" · "}
                    {a.client_confirmed_at ? "confirmed by client" : a.status}
                  </span>
                </label>
                {["scheduled", "confirmed"].includes(a.status) && (
                  <span style={{ display: "flex", gap: 6 }}>
                    <button className="btn ghost sm"
                      onClick={() => post("/api/admin/appointments", { id: a.id, status: "completed" }, "appt-" + a.id, "PATCH")}>
                      Done
                    </button>
                    <button className="btn ghost sm"
                      onClick={() => post("/api/admin/appointments", { id: a.id, status: "cancelled" }, "appt-" + a.id, "PATCH")}>
                      Cancel
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <label className="f">What
          <input value={appt.title} onChange={(e) => setAppt({ ...appt, title: e.target.value })}
            placeholder="Listing consultation" /></label>
        <div className="row">
          <label className="f">Type
            <select value={appt.kind} onChange={(e) => setAppt({ ...appt, kind: e.target.value })}>
              {["consultation", "showing", "listing_appointment", "inspection", "appraisal",
                "walkthrough", "closing", "call", "other"].map((k) => (
                <option key={k} value={k}>{k.replace(/_/g, " ")}</option>
              ))}
            </select></label>
          <label className="f">When
            <input type="datetime-local" value={appt.startsAt}
              onChange={(e) => setAppt({ ...appt, startsAt: e.target.value })} /></label>
        </div>
        <label className="f">Where<span className="hint">Address, or a meeting link</span>
          <input value={appt.location} onChange={(e) => setAppt({ ...appt, location: e.target.value })} /></label>
        <label className="f">Anything they should bring or know
          <textarea value={appt.details} onChange={(e) => setAppt({ ...appt, details: e.target.value })} /></label>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn" disabled={!appt.title.trim() || !appt.startsAt || busy === "newappt"}
            onClick={async () => {
              const ok = await post("/api/admin/appointments", { fileId, ...appt }, "newappt");
              if (ok) setAppt({ title: "", kind: "consultation", startsAt: "", location: "", details: "" });
            }}>
            {busy === "newappt" ? "Scheduling…" : "Schedule and notify"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Stage</h2>
        <p className="muted small">Moving the stage posts an update in their thread.</p>
        <select value={stage} onChange={(e) => setStage(e.target.value)}>
          {stages.map((s, i) => <option key={s[0]} value={i}>{i + 1}. {s[0]}</option>)}
        </select>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn ghost" disabled={Number(stage) === stageIndex || busy === "stage"}
            onClick={() => act("stage", { stageIndex: Number(stage) }, "stage")}>
            {busy === "stage" ? "Updating…" : "Update stage"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Assign</h2>
        <div className="row">
          <label className="f">Who
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Choose a person</option>
              {pros.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.first_name} {p.last_name ?? ""} ({p.role.replace("_", " ")})
                </option>
              ))}
            </select></label>
          <label className="f">As
            <select value={assignRole} onChange={(e) => setAssignRole(e.target.value)}>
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
      </div>

      <div className="card">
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

      <div className="card">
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
    </>
  );
}
