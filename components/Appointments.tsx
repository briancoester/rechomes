"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Appt = {
  id: string; title: string; kind: string; starts_at: string; ends_at: string | null;
  location: string | null; details: string | null; status: string; client_confirmed_at: string | null;
};

export default function Appointments({ appts }: { appts: Appt[] }) {
  const [busy, setBusy] = useState("");
  const router = useRouter();

  const upcoming = appts.filter(
    (a) => ["scheduled", "confirmed"].includes(a.status) && new Date(a.starts_at) >= new Date()
  );
  const past = appts.filter((a) => !upcoming.includes(a));

  async function confirm(id: string) {
    setBusy(id);
    await fetch("/api/appointments/confirm", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
    });
    setBusy(""); router.refresh();
  }

  const when = (a: Appt) =>
    new Date(a.starts_at).toLocaleString(undefined, {
      weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
    });

  return (
    <>
      <h2>Appointments</h2>
      {upcoming.length === 0 && past.length === 0 && (
        <p className="muted">Nothing scheduled yet. Your agent will set up the first one.</p>
      )}

      {upcoming.map((a) => (
        <div key={a.id} style={{ paddingTop: 12 }}>
          <span className={`status ${a.client_confirmed_at ? "done" : ""}`}>
            {a.client_confirmed_at ? "Confirmed" : "Awaiting your confirmation"}
          </span>
          <h3 style={{ marginTop: 6 }}>{a.title}</h3>
          <p style={{ margin: "2px 0" }}>{when(a)}</p>
          {a.location && <p className="muted small" style={{ margin: 0 }}>{a.location}</p>}
          {a.details && <p className="small" style={{ marginTop: 6 }}>{a.details}</p>}
          {!a.client_confirmed_at && (
            <button className="btn" style={{ marginTop: 12 }} disabled={busy === a.id}
              onClick={() => confirm(a.id)}>
              {busy === a.id ? "Confirming…" : "Confirm I'll be there"}
            </button>
          )}
        </div>
      ))}

      {past.length > 0 && (
        <ul className="tasks" style={{ marginTop: upcoming.length ? 18 : 8 }}>
          {past.map((a) => (
            <li key={a.id} className="checked">
              <label>
                {a.title}
                <br />
                <span className="muted small">
                  {new Date(a.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {" · "}{a.status}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
