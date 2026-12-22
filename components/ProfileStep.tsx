"use client";
import { useEffect, useRef, useState } from "react";
import { formatPhoneInput } from "@/lib/phone";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import SmsConsent from "@/components/SmsConsent";
import { SMS_TEXT, clearPendingSignup, phoneDigits, phoneOk, readPendingSignup } from "@/lib/consent";

export default function ProfileStep({ dest, total, smsAsked = false }: { dest: string; total: number; smsAsked?: boolean }) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const [v, setV] = useState({ first: "", last: "", phone: "", sms: true });
  const [err, setErr] = useState("");
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const refs = { first: useRef<HTMLInputElement>(null), last: useRef<HTMLInputElement>(null), phone: useRef<HTMLInputElement>(null) };
  const set = (k: string, val: any) => setV((x) => ({ ...x, [k]: val }));
  const digits = phoneDigits(v.phone);
  const [auto, setAuto] = useState(true); // true while we try the details typed on the get-started page

  async function persist(x: { first: string; last: string; phone: string; sms: boolean }): Promise<string> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return "Your session expired. Please sign in again.";
    const d = phoneDigits(x.phone);
    const phone = d.slice(-10) || null;
    const upd: Record<string, any> = { first_name: x.first.trim(), last_name: x.last.trim(), phone };
    if (phone && !smsAsked) upd.sms_asked_at = new Date().toISOString();   // asked once, Yes or No
    if (phone && x.sms && !smsAsked) { upd.sms_consent = true; upd.sms_consent_at = new Date().toISOString(); upd.sms_consent_text = SMS_TEXT; }
    const { error } = await supabase.from("profiles").update(upd).eq("id", user.id);
    return error ? "We couldn't save that. Please try again." : "";
  }

  // People who typed their details before confirming their email are not asked twice.
  useEffect(() => {
    const p = readPendingSignup();
    clearPendingSignup();
    if (!p) { setAuto(false); return; }
    setV({ first: p.first, last: p.last, phone: formatPhoneInput(p.phone), sms: p.sms });
    persist(p).then((m) => { if (!m) router.push(dest); else { setAuto(false); setErr(m); } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fail = (k: keyof typeof refs, m: string) => { setBad(k); setErr(m); refs[k].current?.focus(); };
    if (!v.first.trim()) return fail("first", "Please enter your first name.");
    if (!v.last.trim()) return fail("last", "Please enter your last name.");
    if (!phoneOk(v.phone)) return fail("phone", "Enter a 10-digit phone number, or leave it blank.");
    setBad(""); setErr(""); setBusy(true);
    const m = await persist(v);
    if (m) { setBusy(false); return setErr(m); }
    router.push(dest);
  }

  if (auto) return (
    <div className="stack"><h1>Setting up your file…</h1><p className="lead" role="status">One moment.</p></div>
  );

  return (
    <div className="stack">
      <ol className="steps" aria-label="Progress">
        <li className="done">1 · Choose</li><li className="done">2 · Confirm email</li><li className="on" aria-current="step">3 · Your file</li>
      </ol>
      <div className="ok" role="status"><span className="tick" aria-hidden="true">✓</span>Email confirmed. You&apos;re in.</div>
      <h1>A little about you</h1>
      <p className="lead">
        {total > 1 ? `Next we'll open ${total} files, one for each goal.` : "Next we'll open your file."} This takes about a minute.
      </p>
      <form className="card" onSubmit={submit} noValidate>
        <div className="row">
          <label className="f" htmlFor="p_first" style={{ marginTop: 0 }}>First name
            <input id="p_first" ref={refs.first} className={bad === "first" ? "bad" : ""} autoComplete="given-name" value={v.first} onChange={(e) => set("first", e.target.value)} />
          </label>
          <label className="f" htmlFor="p_last" style={{ marginTop: 0 }}>Last name
            <input id="p_last" ref={refs.last} className={bad === "last" ? "bad" : ""} autoComplete="family-name" value={v.last} onChange={(e) => set("last", e.target.value)} />
          </label>
        </div>
        <label className="f" htmlFor="p_phone">Mobile phone <span className="hint">Optional</span>
          <input id="p_phone" ref={refs.phone} className={bad === "phone" ? "bad" : ""} type="tel" inputMode="tel" autoComplete="tel"
            placeholder="(301) 555-0123" value={v.phone} onChange={(e) => set("phone", formatPhoneInput(e.target.value))} />
        </label>
        {!smsAsked && <SmsConsent value={v.sms} onChange={(sms) => set("sms", sms)} />}
        <p className="err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
        <p className="fine">Your information stays private and is never sold.</p>
      </form>
    </div>
  );
}
