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
  const [pick, setPick] = useState<Record<string, string>>({});
  const [intro, setIntro] = useState(true);
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  const [lo, setLo] = useState({ firstName: "", lastName: "", email: "", phone: "", company: "", nmls: "" });

  const label = (p: Person) => `${p.name}${p.company ? ` · ${p.company}` : ""}`;
  const choose = (role: string, text: string) => setPick((s) => ({ ...s, [role]: text }));
  const idFor = (role: string, pool: Person[]) => pool.find((p) => label(p) === pick[role])?.id;

  async function call(action: string, role: string, professionalId?: string, tag?: string) {
    setBusy(tag ?? role + action); setErr(""); setOk("");
    const res = await fetch("/api/admin/file", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, action, payload: { role, professionalId, notifyClient: intro } }) });
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) { setErr(j.error ?? "That didn't go through."); return false; }
    setPick((s) => ({ ...s, [role]: "" })); router.refresh(); return true;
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
      {PARTIES.map((pt) => {
        const pool = people.filter((p) => pt.pool(p.role));
        const cur = current[pt.role];
        const picked = idFor(pt.role, pool);
        const same = !!cur && picked === cur.id;
        const needsLO = pt.role === "loan_officer" && !cur && ["buy", "finance"].includes(journeyKey);
        return (
          <section key={pt.role} style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <div className="muted small" style={{ textTransform: "uppercase", letterSpacing: ".05em", fontWeight: 700 }}>{pt.title}</div>
            <p style={{ margin: "4px 0 8px" }}>
              {cur ? <><b>{cur.name}</b>{cur.company ? ` · ${cur.company}` : ""}<span className="muted small"> {[cur.phone, cur.email].filter(Boolean).join(" · ")}</span></>
                : <span className="muted">{needsLO ? "Not assigned yet. Needed for pre-approval." : "Not assigned yet."}</span>}
            </p>
            <input list={`dl_${pt.role}`} value={pick[pt.role] ?? ""} onChange={(e) => choose(pt.role, e.target.value)}
              placeholder={cur ? `Change ${pt.title.toLowerCase()}: start typing a name` : pt.blank + ": start typing a name"} aria-label={`Look up ${pt.title}`} />
            <datalist id={`dl_${pt.role}`}>{pool.map((p) => <option key={p.id} value={label(p)} />)}</datalist>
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
