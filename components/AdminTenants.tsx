"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type Tenant = { id: string; name: string; email: string | null; phone: string | null; is_primary: boolean; notes: string | null };
export type Lease = { monthly_rent: number | null; security_deposit: number | null; pet_deposit: number | null; rent_due_day: number | null; lease_start: string | null; lease_end: string | null; renewal_date: string | null; notes: string | null } | null;

const fmtPhone = (d: string | null) => (d && d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d ?? "");
const fmt = (d: string) => (d ? "$" + Number(d).toLocaleString("en-US") : "");
const num = (v: string, n = 5) => v.replace(/\D/g, "").slice(0, n);
const blank = { name: "", email: "", phone: "", notes: "", isPrimary: false };

/** Staff card on a rental-property file: who the tenants are and what the lease says. */
export default function AdminTenants({ fileId, tenants, lease, requestLink }: { fileId: string; tenants: Tenant[]; lease: Lease; requestLink?: string }) {
  const router = useRouter();
  const [t, setT] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [terms, setTerms] = useState({
    monthlyRent: lease?.monthly_rent != null ? String(Math.round(lease.monthly_rent)) : "", securityDeposit: lease?.security_deposit != null ? String(Math.round(lease.security_deposit)) : "",
    petDeposit: lease?.pet_deposit != null ? String(Math.round(lease.pet_deposit)) : "", rentDueDay: lease?.rent_due_day != null ? String(lease.rent_due_day) : "",
    leaseStart: lease?.lease_start ?? "", leaseEnd: lease?.lease_end ?? "", renewalDate: lease?.renewal_date ?? "", notes: lease?.notes ?? "",
  });
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");

  async function post(body: any, tag: string, msg: string) {
    setBusy(tag); setErr(""); setOk("");
    const res = await fetch("/api/admin/tenants", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, ...body }) });
    const j = await res.json().catch(() => ({}));
    setBusy("");
    if (!res.ok) { setErr(j.error ?? "That didn't save."); return false; }
    setOk(msg); router.refresh(); return true;
  }
  const saveTenant = async () => {
    if (await post(editing ? { action: "update", id: editing, ...t } : { action: "add", ...t, isPrimary: t.isPrimary || tenants.length === 0 }, "tenant", editing ? "Tenant updated." : "Tenant added.")) { setT(blank); setEditing(null); }
  };
  const set = (k: string, v: string) => setTerms((s) => ({ ...s, [k]: v }));

  return (
    <div className="card stack" id="tenant" style={{ scrollMarginTop: 12 }}>
      <h2 style={{ margin: 0 }}>Tenant and lease</h2>

      <div>
        <b>Tenants</b>
        {tenants.length === 0 && <p className="muted small" style={{ margin: "4px 0 0" }}>No tenant yet. Add one once a lease is signed.</p>}
        <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, display: "grid", gap: 8 }}>
          {tenants.map((x) => (
            <li key={x.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px" }}>
              <b>{x.name}</b>{x.is_primary && <span className="tag" style={{ marginLeft: 6 }}>Primary</span>}
              <div className="muted small">{[fmtPhone(x.phone), x.email].filter(Boolean).join(" · ") || "No contact details yet"}</div>
              {x.notes && <div className="small">{x.notes}</div>}
              <div className="actions" style={{ marginTop: 6 }}>
                <button type="button" className="linkbtn" onClick={() => { setEditing(x.id); setT({ name: x.name, email: x.email ?? "", phone: fmtPhone(x.phone), notes: x.notes ?? "", isPrimary: x.is_primary }); }}>Edit</button>
                {x.phone && <a className="linkbtn" href={`tel:+1${x.phone}`}>Call</a>}
                {x.email && <a className="linkbtn" href={`mailto:${x.email}`}>Email</a>}
                {x.email && <button type="button" className="linkbtn" disabled={busy === "l" + x.id} onClick={() => post({ action: "send_link", id: x.id }, "l" + x.id, `Service request link sent to ${x.name}.`)}>Send service link</button>}
                <button type="button" className="linkbtn" style={{ color: "var(--warn)" }} onClick={() => confirm(`Remove ${x.name}?`) && post({ action: "remove", id: x.id }, "rm", "Tenant removed.")}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
        <details open={!!editing || tenants.length === 0} style={{ marginTop: 10 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{editing ? "Edit tenant" : "+ Add a tenant"}</summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <label className="f">Name<input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
            <div className="row">
              <label className="f">Email<input type="email" value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} /></label>
              <label className="f">Phone<input inputMode="tel" value={t.phone} onChange={(e) => setT({ ...t, phone: e.target.value })} /></label>
            </div>
            <label className="f">Notes <span className="hint">optional</span><input value={t.notes} onChange={(e) => setT({ ...t, notes: e.target.value })} /></label>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={t.isPrimary} onChange={(e) => setT({ ...t, isPrimary: e.target.checked })} /> Primary tenant</label>
            <div className="actions">
              <button type="button" className="btn" disabled={!t.name.trim() || busy === "tenant"} onClick={saveTenant}>{busy === "tenant" ? "Saving…" : editing ? "Save tenant" : "Add tenant"}</button>
              {editing && <button type="button" className="btn ghost" onClick={() => { setEditing(null); setT(blank); }}>Cancel</button>}
            </div>
          </div>
        </details>
      </div>

      {requestLink && (
        <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <b>Tenant service link</b>
          <p className="muted small" style={{ margin: "4px 0 8px" }}>A tenant who opens this can request a repair or other service without signing in. The team, owner and primary tenant are emailed.</p>
          <button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(requestLink); setOk("Link copied."); } catch { setErr("Couldn't copy. Use Send service link on a tenant instead."); } }}>Copy link</button>
        </div>
      )}

      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        <b>Lease terms</b>
        <div className="row">
          <label className="f">Monthly rent<input inputMode="numeric" autoComplete="off" placeholder="$" value={fmt(terms.monthlyRent)} onChange={(e) => set("monthlyRent", num(e.target.value))} /></label>
          <label className="f">Rent due on day<input inputMode="numeric" placeholder="1" value={terms.rentDueDay} onChange={(e) => set("rentDueDay", e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="f">Security deposit<input inputMode="numeric" autoComplete="off" placeholder="$" value={fmt(terms.securityDeposit)} onChange={(e) => set("securityDeposit", num(e.target.value))} /></label>
          <label className="f">Pet deposit <span className="hint">optional</span><input inputMode="numeric" autoComplete="off" placeholder="$" value={fmt(terms.petDeposit)} onChange={(e) => set("petDeposit", num(e.target.value))} /></label>
        </div>
        <div className="row">
          <label className="f">Lease start<input type="date" value={terms.leaseStart} onChange={(e) => set("leaseStart", e.target.value)} /></label>
          <label className="f">Lease end<input type="date" value={terms.leaseEnd} onChange={(e) => set("leaseEnd", e.target.value)} /></label>
        </div>
        <label className="f">Renewal date<input type="date" value={terms.renewalDate} onChange={(e) => set("renewalDate", e.target.value)} /></label>
        <label className="f">Notes <span className="hint">optional</span><textarea value={terms.notes} onChange={(e) => set("notes", e.target.value)} /></label>
        <div className="actions" style={{ marginTop: 10 }}>
          <button type="button" className="btn" disabled={busy === "lease"} onClick={() => post({ action: "lease", terms }, "lease", "Lease terms saved.")}>{busy === "lease" ? "Saving…" : "Save lease terms"}</button>
        </div>
      </div>
      {ok && <p className="ok" role="status" style={{ margin: 0 }}>{ok}</p>}
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}
