"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { GOAL_ORDER, GOAL_TEXT, GoalIcon, parseGoals, type Goal } from "@/lib/icons";

/**
 * Get-started flow: choose goals, confirm your email with a 6-digit code, then land in the
 * welcome step. A typed code cannot be "used up" by an email scanner and works from any device.
 * `staff` mode is the plain team sign-in: no goals, and it never creates accounts.
 */
const OTP_LENGTH = 6;
const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

function attribution(): Record<string, string> {
  const p = new URLSearchParams(window.location.search);
  const o = store.get<Record<string, string>>("rec_attr") || {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((k) => { const v = p.get(k); if (v) o[k] = v.slice(0, 100); });
  if (!o.referrer && document.referrer) o.referrer = document.referrer.slice(0, 200);
  if (!o.landing) o.landing = window.location.pathname;
  store.set("rec_attr", o);
  return o;
}

function Steps({ at }: { at: 1 | 2 | 3 }) {
  const names = ["1 · Choose", "2 · Confirm email", "3 · Your file"];
  return (
    <ol className="steps" aria-label="Progress">
      {names.map((n, i) => <li key={n} className={i + 1 < at ? "done" : i + 1 === at ? "on" : ""} aria-current={i + 1 === at ? "step" : undefined}>{n}</li>)}
    </ol>
  );
}

export default function SignIn({ staff = false, next, start }: { staff?: boolean; next?: string; start?: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [picked, setPicked] = useState<Goal[]>([]);
  const [err, setErr] = useState({ goal: "", email: "", code: "" });
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const supabase = supabaseBrowser();
  const googleOn = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";
  const head = useRef<HTMLHeadingElement>(null);
  const firstTile = useRef<HTMLButtonElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/go";
  const goalsParam = picked.join(",");
  const landing = !staff && goalsParam ? `/go?goals=${goalsParam}` : safeNext;

  // Restore choices: a deep link (?start=sell) wins, then anything saved on this device.
  useEffect(() => {
    if (staff) return;
    const merged = parseGoals([...(start ? [start] : []), ...(store.get<string[]>("rec_picked") || [])].join(","));
    if (merged.length) setPicked(merged);
    const e = store.get<string>("rec_email"); if (e) setEmail(e);
    attribution();
  }, [staff, start]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => { if (stage === "code") head.current?.focus({ preventScroll: true }); }, [stage]);

  function toggle(g: Goal) {
    const n = picked.includes(g) ? picked.filter((x) => x !== g) : GOAL_ORDER.filter((x) => x === g || picked.includes(x));
    setPicked(n); store.set("rec_picked", n); setErr((e) => ({ ...e, goal: "" }));
  }

  async function google() {
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(landing)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, queryParams: { access_type: "offline", prompt: "consent" } },
    });
    if (error) { setErr((e) => ({ ...e, email: error.message })); setBusy(false); }
  }

  async function sendCode(e?: React.FormEvent, resend = false) {
    e?.preventDefault();
    const addr = email.trim().toLowerCase();
    const goalMsg = !staff && !picked.length ? "Choose at least one so we know what to set up." : "";
    const emailMsg = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr) ? "" : "Enter a valid email address.";
    if (!resend) {
      setErr({ goal: goalMsg, email: emailMsg, code: "" });
      if (goalMsg) return firstTile.current?.focus();
      if (emailMsg) return emailRef.current?.focus();
    }
    setBusy(true);
    const meta = staff ? undefined : { signup_source: "my.rec.homes/get-started", signup_goals: picked, ...attribution() };
    const { error } = await supabase.auth.signInWithOtp({
      email: addr,
      options: {
        shouldCreateUser: !staff,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(landing)}`,
        ...(meta ? { data: meta } : {}),
      },
    });
    setBusy(false);
    if (error) {
      const m = staff && /not allowed|signups/i.test(error.message)
        ? "That email isn't set up for team access. Ask your admin to invite you."
        : /rate|too many/i.test(error.message) || (error as any).status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : error.message;
      setErr((x) => (stage === "code" ? { ...x, code: m } : { ...x, email: m }));
      return;
    }
    setEmail(addr); store.set("rec_email", addr); setCode(""); setErr({ goal: "", email: "", code: "" });
    setStage("code"); setWait(60);
  }

  async function verify(e?: React.FormEvent, value?: string) {
    e?.preventDefault();
    const token = (value ?? code).replace(/\D/g, "");
    if (token.length < OTP_LENGTH) return setErr((x) => ({ ...x, code: "Enter the code from your email." }));
    setBusy(true); setErr((x) => ({ ...x, code: "" }));
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      setErr((x) => ({ ...x, code: "That code is incorrect or has expired. Check it or send a new one." }));
      setBusy(false); codeRef.current?.select(); return;
    }
    store.del("rec_picked");
    window.location.href = landing;
  }

  /* ---------- Step 2: confirm ---------- */
  if (stage === "code")
    return (
      <div className="stack">
        {!staff && <Steps at={2} />}
        <h1 ref={head} tabIndex={-1}>Check your email</h1>
        <p className="lead">We sent a sign-in code to <b>{email}</b>. Enter it below. You can also tap the link in the same email.</p>
        <form className="card" onSubmit={verify} noValidate>
          <label className="f" htmlFor="code" style={{ marginTop: 0 }}>Sign-in code</label>
          <input
            id="code" ref={codeRef} className="codebox" type="text" inputMode="numeric" pattern="[0-9]*"
            autoComplete="one-time-code" maxLength={10} placeholder="••••••" autoFocus value={code}
            onChange={(ev) => {
              const v = ev.target.value.replace(/\D/g, ""); setCode(v);
              if (v.length === OTP_LENGTH && !busy) verify(undefined, v);
            }}
          />
          <p className="err" role="alert">{err.code}</p>
          <button className="btn" disabled={busy}>{busy ? "Confirming…" : "Confirm and continue"}</button>
          <p className="fine">
            Nothing yet? Check spam or promotions.{" "}
            <button className="linkbtn" type="button" disabled={busy || wait > 0} onClick={() => sendCode(undefined, true)}>
              {wait > 0 ? `Send a new code (${wait}s)` : "Send a new code"}
            </button>{" · "}
            <button className="linkbtn" type="button" onClick={() => { setStage("email"); setCode(""); setErr({ goal: "", email: "", code: "" }); }}>
              Use a different email
            </button>
          </p>
        </form>
      </div>
    );

  /* ---------- Team sign-in ---------- */
  if (staff)
    return (
      <div className="stack">
        <h1>Team sign-in</h1>
        <p className="lead">For Real Estate Connection admins, staff, and agents. Use the email your admin invited.</p>
        <form className="card" onSubmit={sendCode} noValidate>
          <label className="f" htmlFor="email" style={{ marginTop: 0 }}>Email</label>
          <input id="email" ref={emailRef} type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
            spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="err" role="alert">{err.email}</p>
          <button className="btn" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in code"}</button>
        </form>
      </div>
    );

  /* ---------- Step 1: choose ---------- */
  const privacy = process.env.NEXT_PUBLIC_PRIVACY_URL, terms = process.env.NEXT_PUBLIC_TERMS_URL;
  return (
    <div className="stack">
      <Steps at={1} />
      <p className="eyebrow">Free · No password · No obligation</p>
      <h1>Your real estate needs. Your real estate connection.</h1>
      <p className="lead">
        REC.Homes can help you buy, sell, rent or finance real estate in Maryland, DC and Virginia.
        Tell us what you want to do and confirm your email. We&apos;ll open a file for each goal, so everything stays in one place.
      </p>

      <form onSubmit={sendCode} noValidate>
        <p className="q" id="qGoals">What would you like to do? <small>Choose all that apply.</small></p>
        <div className="tiles" role="group" aria-labelledby="qGoals">
          {GOAL_ORDER.map((g, i) => (
            <button key={g} ref={i === 0 ? firstTile : undefined} type="button"
              className={"tile" + (GOAL_TEXT[g].accent ? " acc" : "")} aria-pressed={picked.includes(g)} onClick={() => toggle(g)}>
              <GoalIcon k={g} /><b>{GOAL_TEXT[g].label}</b><span>{GOAL_TEXT[g].desc}</span>
            </button>
          ))}
        </div>
        <p className="err" role="alert">{err.goal}</p>

        <div className="card" style={{ marginTop: 14 }}>
          {googleOn && (
            <>
              <button type="button" className="btn ghost" style={{ marginTop: 0 }} onClick={google} disabled={busy}>Continue with Google</button>
              <p className="fine" style={{ textAlign: "center" }}>or</p>
            </>
          )}
          <label className="f" htmlFor="email" style={{ marginTop: 0 }}>Your email</label>
          <input id="email" ref={emailRef} className={err.email ? "bad" : ""} type="email" inputMode="email" autoComplete="email"
            autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={email}
            onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err.email} aria-describedby="emailErr" />
          <p className="err" id="emailErr" role="alert">{err.email}</p>
          <button className="btn" disabled={busy}>{busy ? "Sending code…" : "Email me a sign-in code"}</button>
          <p className="fine">
            New here or coming back, it&apos;s the same step. By continuing you agree to our{" "}
            {terms ? <a href={terms} target="_blank" rel="noopener">Terms</a> : "Terms"} and{" "}
            {privacy ? <a href={privacy} target="_blank" rel="noopener">Privacy Policy</a> : "Privacy Policy"} and to be contacted
            about your real estate goals. You choose how we reach you, and you can change it anytime.
          </p>
        </div>
      </form>
    </div>
  );
}
