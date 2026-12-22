"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type Member = {
  id: string; email: string; first_name: string; last_name: string | null;
  role: string; title: string | null; license_number: string | null; company?: string | null; phone?: string | null; active: boolean;
};

const ROLES = [
  { v: "admin", l: "Admin", d: "Full control, including managing the team" },
  { v: "staff", l: "Office staff", d: "Sees every file, sets up clients, assigns work" },
  { v: "agent", l: "Agent", d: "Sees only the files assigned to them" },
  { v: "loan_officer", l: "Loan officer", d: "Sees only the files assigned to them" },
];
const label = (r: string) => ROLES.find((x) => x.v === r)?.l ?? r;

export default function TeamManager({ members, meId, ownerEmail, staffUrl }:
  { members: Member[]; meId: string; ownerEmail: string; staffUrl: string }) {
  const router = useRouter();
  const [editId, setEditId] = useState<string | null>(null);
  const [nm, setNm] = useState({ firstName: "", lastName: "" });
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", role: "agent", title: "", license: "", company: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ name: string; email: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setDone(null);
    const res = await fetch("/api/admin/team", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f),
    });
    const j = await res.json().catch(() => ({ error: "The server isn't fully set up yet: the Supabase service key is missing in Netlify." }));
    setBusy(false);
    if (!res.ok) return setErr(j.error || "Something went wrong.");
    setDone({ name: f.firstName, email: f.email.trim().toLowerCase(), emailed: j.emailed });
    setF({ firstName: "", lastName: "", email: "", role: "agent", title: "", license: "", company: "", phone: "" });
    router.refresh();
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setErr("");
    const res = await fetch("/api/admin/team", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...body }),
    });
    const j = await res.json().catch(() => ({ error: "The server isn't fully set up yet: the Supabase service key is missing in Netlify." }));
    if (!res.ok) return setErr(j.error || "Something went wrong.");
    router.refresh();
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(staffUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const mailto = done
    ? `mailto:${done.email}?subject=${encodeURIComponent("Your My.REC.Homes team sign-in")}&body=${encodeURIComponent(
        `Hi ${done.name},\n\nYou've been added to the Real Estate Connection team. Sign in here with this email address:\n${staffUrl}\n\nYou'll get a 6-digit code by email each time. No password needed.`)}`
    : "";

  const team = members.filter((m) => m.role !== "client");

  return (
    <div className="stack">
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Add a team member</h2>
        <p className="muted small" style={{ margin: 0 }}>
          They sign in at <b>{staffUrl}</b> with a code sent to their email. No passwords.
        </p>
        <form onSubmit={invite} className="stack">
          <div className="row">
            <label className="f">First name<input value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></label>
            <label className="f">Last name<input value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></label>
          </div>
          <label className="f">Email<input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
          <label className="f">
            Role
            <select value={f.role} onChange={(e) => set("role", e.target.value)}>
              {ROLES.map((r) => <option key={r.v} value={r.v}>{r.l} — {r.d}</option>)}
            </select>
          </label>
          {f.role === "loan_officer" && (
            <div className="row">
              <label className="f">Lender / company<input value={f.company} onChange={(e) => set("company", e.target.value)} placeholder="Example Mortgage" /></label>
              <label className="f">Phone<input inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></label>
            </div>
          )}
          <div className="row">
            <label className="f">Title <span className="hint">optional</span><input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Buyer's agent" /></label>
            <label className="f">{f.role === "loan_officer" ? "NMLS #" : "License #"} <span className="hint">optional</span><input value={f.license} onChange={(e) => set("license", e.target.value)} /></label>
          </div>
          <p className="err">{err}</p>
          <button className="btn" disabled={busy}>{busy ? "Adding…" : "Add to team"}</button>
        </form>

        {done && (
          <div className="card" style={{ background: "var(--bg, #f6f4ef)" }}>
            <b>{done.name} is on the team.</b>
            <p className="small" style={{ margin: "6px 0" }}>
              {done.emailed ? `We emailed ${done.email} their sign-in link.` : "No invite email was sent (email isn't set up yet), so send them this link yourself:"}
            </p>
            <div className="actions">
              <button className="btn ghost sm" type="button" onClick={copy}>{copied ? "Copied" : "Copy sign-in link"}</button>
              <a className="btn ghost sm" href={mailto}>Email it myself</a>
            </div>
          </div>
        )}
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Your team</h2>
        {team.length === 0 && <p className="muted">No one yet.</p>}
        {team.map((m) => {
          const isOwner = m.email.toLowerCase() === ownerEmail;
          const isMe = m.id === meId;
          const name = [m.first_name, m.last_name].filter(Boolean).join(" ") || m.email;
          return (
            <div key={m.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 10, opacity: m.active ? 1 : 0.55 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <div>
                  <b>{name}</b>{isOwner && " · Owner"}{isMe && " · You"}{!m.active && " · Deactivated"}
                  <div className="muted small">{m.email}{m.company ? ` · ${m.company}` : ""}{m.title ? ` · ${m.title}` : ""}{m.license_number ? ` · ${m.role === "loan_officer" ? "NMLS" : "Lic."} ${m.license_number}` : ""}</div>
                  <a className="small" href={`/admin/profile?for=${m.id}`}>Edit agent page</a>
                  {" · "}<button type="button" className="linkbtn small" onClick={() => { setEditId(editId === m.id ? null : m.id); setNm({ firstName: m.first_name ?? "", lastName: m.last_name ?? "" }); }}>Edit name</button>
                  {editId === m.id && (
                    <div className="stack" style={{ marginTop: 8 }}>
                      <div className="row">
                        <label className="f">First name<input value={nm.firstName} onChange={(e) => setNm({ ...nm, firstName: e.target.value })} /></label>
                        <label className="f">Last name<input value={nm.lastName} onChange={(e) => setNm({ ...nm, lastName: e.target.value })} /></label>
                      </div>
                      <div className="actions">
                        <button type="button" className="btn sm" disabled={!nm.firstName.trim()} onClick={async () => { await patch(m.id, nm); setEditId(null); }}>Save name</button>
                        <button type="button" className="btn ghost sm" onClick={() => setEditId(null)}>Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
                {!isOwner && !isMe && (
                  <div className="actions">
                    <select value={m.role} aria-label={`Role for ${name}`} onChange={(e) => patch(m.id, { role: e.target.value })}>
                      {ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
                    </select>
                    <button className="btn ghost sm" type="button" onClick={() => patch(m.id, { active: !m.active })}>
                      {m.active ? "Deactivate" : "Reactivate"}
                    </button>
                  </div>
                )}
                {(isOwner || isMe) && <span className="muted small">{label(m.role)}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
