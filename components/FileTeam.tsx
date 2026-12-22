"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type Person = { id: string; name: string; role: string; company?: string | null; phone?: string | null; email?: string | null };
type Current = Partial<Record<"agent" | "loan_officer" | "staff", Person>>;

const PARTIES: { role: "agent" | "loan_officer" | "staff"; title: string; pool: (r: string) => boolean; blank: string }[] = [
  { role: "agent", title: "Real estate agent", pool: (r) => r === "agent" || r === "admin", blank: "Search agents" },
  { role: "loan_officer", title: "Loan officer", pool: (r) => r === "loan_officer", blank: "Search loan officers" },
  { role: "staff", title: "Office staff (client coordinator)", pool: (r) => r === "staff" || r === "admin", blank: "Search staff" },
];

/** One lookup per party on the file. Pick someone, assign and introduce, reassign, re-send the introduction, or remove. */
export default function FileTeam({ fileId, journeyKey, current, people }: { fileId: string; journeyKey: string; current: Current; people: Person[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Record<string, string>>({});
  const [q, setQ] = useState<Record<string, string>>({});
  const [open, setOpen] = useState("");
  const [intro, setIntro] = useState(true);
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [lo, setLo] = useState({ firstName: "", lastName: "", email: "", phone: "", company: "", nmls: "" });

  const label = (p: Person) => `${p.name}${p.company ? ` · ${p.company}` : ""}`;

  async function call(action: string, role: string, professionalId?: string, tag?: string) {
    setBusy(tag ?? role + action); setErr(""); setOk("");
    const res = await fetch("/api/admin/file", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, action, payload: { role, professionalId, notifyClient: intro } }) });
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) { setErr(j.error ?? "That didn't go through."); return false; }
    setSel((s) => ({ ...s, [role]: "" })); setQ((s) => ({ ...s, [role]: "" })); setOpen(""); router.refresh(); return true;
  }
  async function addLO() {
    setBusy("lo"); setErr("");
    const res = await fetch("/api/admin/loan-officer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lo) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setBusy(""); return setErr(j.error ?? "Couldn't add the loan officer."); }
    setLo({ firstName: "", lastName: "", email: "", phone: "", company: "", nmls: "" });
    if (await call("assign", "loan_officer", j.id, "lo")) setOk("Loan officer added and assigned.");
  }

  return (
    <div className="card stack" id="assign" style={{ scrollMarginTop: 12 }}>
      <h2 style={{ margin: 0 }}>Team on this file</h2>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".93rem" }}>
        <input type="checkbox" checked={intro} onChange={(e) => setIntro(e.target.checked)} style={{ width: "auto" }} />
        Message and email the client an introduction when I assign
      </label>
      {PARTIES.filter((pt) => !(["listing", "rent"].includes(journeyKey) && pt.role === "loan_officer")).map((pt) => {
        const pool = people.filter((p) => pt.pool(p.role));
        const cur = current[pt.role];
        const picked = sel[pt.role] || undefined;
        const pickedP = pool.find((p) => p.id === picked);
        const shown = pool.filter((p) => label(p).toLowerCase().includes((q[pt.role] ?? "").toLowerCase()));
        const same = !!cur && picked === cur.id;
        const needsLO = pt.role === "loan_officer" && !cur && ["buy", "finance"].includes(journeyKey);
        return (
          <section key={pt.role} style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <div className="muted small" style={{ textTransform: "uppercase", letterSpacing: ".05em", fontWeight: 700 }}>{pt.title}</div>
            <p style={{ margin: "4px 0 8px" }}>
              {cur ? <><b>{cur.name}</b>{cur.company ? ` · ${cur.company}` : ""}<span className="muted small"> {[cur.phone, cur.email].filter(Boolean).join(" · ")}</span></>
                : <span className="muted">{needsLO ? "Not assigned yet. Needed for pre-approval." : "Not assigned yet."}</span>}
            </p>
            <div style={{ position: "relative" }}>
              <input value={open === pt.role ? (q[pt.role] ?? "") : pickedP ? label(pickedP) : (q[pt.role] ?? "")}
                onFocus={() => { setOpen(pt.role); setQ((x) => ({ ...x, [pt.role]: "" })); }}
                onChange={(e) => { setQ((x) => ({ ...x, [pt.role]: e.target.value })); setSel((x) => ({ ...x, [pt.role]: "" })); setOpen(pt.role); }}
                onBlur={() => setTimeout(() => setOpen((o) => (o === pt.role ? "" : o)), 150)}
                placeholder={cur ? `Change ${pt.title.toLowerCase()}: tap to see everyone` : `${pt.blank}: tap to see everyone`}
                aria-label={`Look up ${pt.title}`} autoComplete="off" />
              {open === pt.role && (
                <ul role="listbox" style={{ position: "absolute", zIndex: 30, left: 0, right: 0, margin: "4px 0 0", padding: 4, listStyle: "none", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, boxShadow: "0 6px 18px rgba(0,0,0,.15)", maxHeight: 240, overflowY: "auto" }}>
                  {shown.length === 0 && <li className="muted small" style={{ padding: 10 }}>No one matches. Add them under Team first.</li>}
                  {shown.map((p) => (
                    <li key={p.id} role="option" aria-selected={sel[pt.role] === p.id}>
                      <button type="button" className="linkbtn" style={{ width: "100%", textAlign: "left", padding: "10px 12px", color: "var(--ink)" }}
                        onMouseDown={(e) => { e.preventDefault(); setSel((x) => ({ ...x, [pt.role]: p.id })); setQ((x) => ({ ...x, [pt.role]: "" })); setOpen(""); }}>
                        <b>{p.name}</b><span className="muted small"> {p.company ? `· ${p.company} ` : ""}· {p.role.replace("_", " ")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="actions" style={{ marginTop: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn sm" disabled={!picked || same || !!busy} onClick={() => call("assign", pt.role, picked, pt.role + "assign")}>
                {busy === pt.role + "assign" ? "Saving…" : cur ? "Reassign and introduce" : "Assign and introduce"}
              </button>
              {cur && <button type="button" className="btn ghost sm" disabled={!!busy} onClick={async () => { if (await call("assign", pt.role, cur.id, pt.role + "re")) setOk(`Re-sent the introduction for ${cur.name}.`); }}>
                {busy === pt.role + "re" ? "Sending…" : "Re-send introduction"}</button>}
              {cur && <button type="button" className="btn ghost sm" disabled={!!busy} onClick={() => confirm(`Remove ${cur.name} from this file?`) && call("unassign", pt.role)}>Remove</button>}
            </div>
            {picked && same && <p className="muted small" style={{ margin: "6px 0 0" }}>Already assigned. Pick someone else to reassign.</p>}
            {pt.role === "loan_officer" && (
              <details style={{ marginTop: 10 }}>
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
                  <div className="actions"><button type="button" className="btn" disabled={!!busy || !lo.firstName.trim() || !lo.email.trim()} onClick={addLO}>{busy === "lo" ? "Adding…" : "Add and assign to this file"}</button></div>
                </div>
              </details>
            )}
          </section>
        );
      })}
      {ok && <p className="ok" role="status" style={{ margin: 0 }}>{ok}</p>}
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <p className="muted small" style={{ margin: 0 }}>Need someone who isn&apos;t listed? Add them under Team, then come back and pick them here.</p>
    </div>
  );
}
