"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

const SMS_TEXT =
  "Yes, text me about my real estate goals. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of any purchase, sale or service.";

export default function ProfileStep({ dest, total }: { dest: string; total: number }) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const [v, setV] = useState({ first: "", last: "", phone: "", sms: false });
  const [err, setErr] = useState("");
  const [bad, setBad] = useState("");
  const [busy, setBusy] = useState(false);
  const refs = { first: useRef<HTMLInputElement>(null), last: useRef<HTMLInputElement>(null), phone: useRef<HTMLInputElement>(null) };
  const set = (k: string, val: any) => setV((x) => ({ ...x, [k]: val }));
  const digits = v.phone.replace(/\D/g, "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fail = (k: keyof typeof refs, m: string) => { setBad(k); setErr(m); refs[k].current?.focus(); };
    if (!v.first.trim()) return fail("first", "Please enter your first name.");
    if (!v.last.trim()) return fail("last", "Please enter your last name.");
    if (v.phone && !(digits.length === 10 || (digits.length === 11 && digits[0] === "1")))
      return fail("phone", "Enter a 10-digit phone number, or leave it blank.");
    setBad(""); setErr(""); setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusy(false); return setErr("Your session expired. Please sign in again."); }
    const phone = digits.slice(-10) || null;
    const upd: Record<string, any> = { first_name: v.first.trim(), last_name: v.last.trim(), phone };
    if (phone && v.sms) { upd.sms_consent = true; upd.sms_consent_at = new Date().toISOString(); upd.sms_consent_text = SMS_TEXT; }
    const { error } = await supabase.from("profiles").update(upd).eq("id", user.id);
    if (error) { setBusy(false); return setErr("We couldn't save that. Please try again."); }
    router.push(dest);
  }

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
            placeholder="(301) 555-0123" value={v.phone} onChange={(e) => set("phone", e.target.value)} />
        </label>
        {digits.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={v.sms} onChange={(e) => set("sms", e.target.checked)} />
            <span>{SMS_TEXT}</span>
          </label>
        )}
        <p className="err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{busy ? "Saving…" : "Continue"}</button>
        <p className="fine">Your information stays private and is never sold.</p>
      </form>
    </div>
  );
}
