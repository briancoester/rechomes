"use client";
import { useRef, useState } from "react";
import { formatPhoneInput } from "@/lib/phone";

type Account = { first: string; last: string; email: string; signedIn: boolean } | null;

/** Save card for the public calculators: name and email create a free account and email the sheet. */
export default function PublicSave({ kind, inputs, account, onPrint }: { kind: "buyer" | "seller"; inputs: any; account: Account; onPrint: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ first: account?.first ?? "", last: account?.last ?? "", email: account?.email ?? "", phone: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState<null | { email: string }>(null);
  const [hp, setHp] = useState("");
  const t0 = useRef(Date.now());
  const privacy = process.env.NEXT_PUBLIC_PRIVACY_URL;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr("");
    let attr: Record<string, string> = {};
    try {
      const q = new URLSearchParams(window.location.search); const o: Record<string, string> = JSON.parse(localStorage.getItem("rec_attr") || "{}");
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((k) => { const v = q.get(k); if (v) o[k] = v.slice(0, 100); });
      if (!o.referrer && document.referrer) o.referrer = document.referrer.slice(0, 200);
      if (!o.landing) o.landing = window.location.pathname;
      localStorage.setItem("rec_attr", JSON.stringify(o)); attr = o;
    } catch { /* private mode */ }
    const res = await fetch("/api/public-sheet", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, inputs, ...f, website: hp, ms: Date.now() - t0.current, attr }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(j.error ?? "That didn't save. Please try again."); return; }
    setDone({ email: f.email.trim() });
  }

  if (done) return (
    <div className="card sc-save" role="status">
      <h3 style={{ margin: 0 }}>Check your email</h3>
      <p style={{ margin: "6px 0 0" }}>We sent this sheet to <b>{done.email}</b>. Open the email to see your saved sheet and your free account. If you already had an account, sign in with that email to keep sheets on your file.</p>
      <div className="sc-actions" style={{ marginTop: 10 }}><button className="btn ghost sm" type="button" onClick={onPrint}>Print or save as PDF</button></div>
    </div>
  );

  return (
    <div className="card sc-save">
      {!open ? (
        <>
          <p style={{ margin: 0 }}><b>Want to keep this?</b> Save it and we&apos;ll email you a copy and set up your free account, so you can come back and update it.</p>
          <div className="sc-actions" style={{ marginTop: 10 }}>
            <button className="btn sm" type="button" onClick={() => setOpen(true)}>Save and email me this sheet</button>
            <button className="btn ghost sm" type="button" onClick={onPrint}>Print or save as PDF</button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="stack" style={{ gap: 0 }}>
          <h3 style={{ margin: 0 }}>Save and email this sheet</h3>
          <p className="muted small" style={{ margin: "4px 0 6px" }}>This creates your free My.REC.Homes account. There is no password to remember.</p>
          <div className="sc-grid">
            <label className="f">First name<input required autoComplete="given-name" value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} /></label>
            <label className="f">Last name<input required autoComplete="family-name" value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} /></label>
          </div>
          <label className="f">Email<input required type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="f">Mobile phone (optional)<input type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: formatPhoneInput(e.target.value) })} placeholder="(555) 555-5555" /></label>
          <input aria-hidden tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} name="website" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
          <p className="muted small" style={{ margin: "8px 0 0" }}>By saving, you create a free account, and we&apos;ll email you this sheet and helpful tips for your goal. Unsubscribe any time.{privacy && <> <a href={privacy} target="_blank" rel="noopener">Privacy</a></>}</p>
          <div className="sc-actions" style={{ marginTop: 10 }}>
            <button className="btn sm" type="submit" disabled={busy}>{busy ? "Saving…" : "Save and email me"}</button>
            <button className="btn ghost sm" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
          <p className="err" role="alert" style={{ margin: "8px 0 0" }}>{err}</p>
        </form>
      )}
    </div>
  );
}
