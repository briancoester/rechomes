"use client";
import { useEffect, useRef, useState } from "react";
import { formatPhoneInput } from "@/lib/phone";
import { supabaseBrowser } from "@/lib/supabase/client";
import { GOAL_ORDER, GOAL_TEXT, GoalIcon, parseGoals, type Goal } from "@/lib/icons";
import { SMS_TEXT, SIGNUP_KEY, phoneDigits, phoneOk } from "@/lib/consent";

/**
 * Get-started flow: choose goals, confirm your email with a 6-digit code, then land in the
 * welcome step. A typed code cannot be "used up" by an email scanner and works from any device.
 * `staff` mode is the plain team sign-in: no goals, and it never creates accounts.
 */
// Shortest code we will send. The real length is set in Supabase (6 to 10 digits), so typing never auto-submits
// early: a code is sent when it is pasted or auto-filled, when it reaches NEXT_PUBLIC_OTP_LENGTH if that is set, or on the button.
const OTP_LENGTH = 6;
const OTP_EXACT = Number(process.env.NEXT_PUBLIC_OTP_LENGTH) || 0;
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

function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  const names = ["1 · Choose", "2 · About you", "3 · Confirm", "4 · Your file"];
  return (
    <ol className="steps" aria-label="Progress">
      {names.map((n, i) => <li key={n} className={i + 1 < at ? "done" : i + 1 === at ? "on" : ""} aria-current={i + 1 === at ? "step" : undefined}>{n}</li>)}
    </ol>
  );
}

type View = "home" | "details" | "code";
type Track = "new" | "returning";
const NOERR = { goal: "", email: "", first: "", last: "", phone: "", code: "" };

export type AgentRef = { slug: string; name: string; first: string };

export default function SignIn({ staff = false, next, start, agent }: { staff?: boolean; next?: string; start?: string; agent?: AgentRef }) {
  const H = (agent ? "h2" : "h1") as "h1";
  const [view, setView] = useState<View>("home");
  const [track, setTrack] = useState<Track>("new");
  const [email, setEmail] = useState("");
  const [returnEmail, setReturnEmail] = useState("");
  const [code, setCode] = useState("");
  const [picked, setPicked] = useState<Goal[]>([]);
  const [me, setMe] = useState({ first: "", last: "", phone: "", sms: false });
  const [err, setErr] = useState(NOERR);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const supabase = supabaseBrowser();
  const googleOn = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";
  const heading = useRef<HTMLHeadingElement>(null);
  const firstTile = useRef<HTMLButtonElement>(null);
  const r = {
    email: useRef<HTMLInputElement>(null), ret: useRef<HTMLInputElement>(null), first: useRef<HTMLInputElement>(null),
    last: useRef<HTMLInputElement>(null), phone: useRef<HTMLInputElement>(null), code: useRef<HTMLInputElement>(null),
  };

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/go";
  const goalsParam = picked.join(",");
  // New people go to the welcome step with their goals; people signing in just go where they belong.
  const goUrl = `/go?goals=${goalsParam}${agent ? `&agent=${encodeURIComponent(agent.slug)}` : ""}`;
  const landing = !staff && track === "new" && goalsParam ? goUrl : safeNext;

  // Restore choices: a deep link (?start=sell) wins, then anything saved on this device.
  useEffect(() => {
    if (staff) return;
    const fromUrl = agent ? new URLSearchParams(window.location.search).get("start") : null;
    const merged = parseGoals([...((start || fromUrl) ? [(start || fromUrl) as string] : []), ...(store.get<string[]>("rec_picked") || [])].join(","));
    if (merged.length) setPicked([merged[0]]);
    const e = store.get<string>("rec_email"); if (e) setReturnEmail(e);
    attribution();
  }, [staff, start, agent]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // "Client login" in the top bar links to /#signin: jump to the email box and focus it.
  useEffect(() => {
    if (staff || agent) return;
    const jump = () => {
      if (window.location.hash !== "#signin") return;
      setView("home");
      setTimeout(() => {
        document.getElementById("signin")?.scrollIntoView({ block: "start", behavior: "smooth" });
        r.ret.current?.focus({ preventScroll: true });
      }, 60);
    };
    jump();
    window.addEventListener("hashchange", jump);
    return () => window.removeEventListener("hashchange", jump);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, agent]);

  useEffect(() => { if (view !== "home") heading.current?.focus({ preventScroll: true }); }, [view]);

  const toTop = () => { if (agent) document.getElementById("get-started-top")?.scrollIntoView({ block: "start" }); else window.scrollTo({ top: 0 }); };
  const go = (v: View) => { setErr(NOERR); setView(v); toTop(); };

  // One goal to start. More can be added from the portal once the first file is open.
  function toggle(g: Goal) {
    const n: Goal[] = picked.length === 1 && picked[0] === g ? [] : [g];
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

  /** Sends the code. `t` is which track the person is on, passed in because state may not have updated yet. */
  async function sendCode(addr: string, t: Track) {
    setBusy(true);
    const meta = staff ? undefined : t === "new"
      ? { signup_source: agent ? `my.rec.homes/agent/${agent.slug}` : "my.rec.homes/get-started", signup_goals: picked, ...(agent ? { agent_slug: agent.slug } : {}), first_name: me.first.trim(), last_name: me.last.trim(), ...attribution() }
      : undefined;
    const { error } = await supabase.auth.signInWithOtp({
      email: addr,
      options: {
        // A returning-user sign-in never creates an account by accident; new people create one here.
        shouldCreateUser: !staff && t === "new",
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(t === "new" && !staff && goalsParam ? goUrl : safeNext)}`,
        ...(meta ? { data: meta } : {}),
      },
    });
    setBusy(false);
    if (error) {
      const m = staff && /not allowed|signups/i.test(error.message)
        ? "That email isn't set up for team access. Ask your admin to invite you."
        : /rate|too many/i.test(error.message) || (error as any).status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : !staff && t === "returning" && /not allowed|signups|not found/i.test(error.message)
            ? "We couldn't find an account with that email. Choose what you'd like to do above to get started."
            : error.message;
      setErr((x) => (view === "code" ? { ...x, code: m } : t === "returning" || staff ? { ...x, email: m } : { ...x, email: m }));
      return false;
    }
    setEmail(addr); store.set("rec_email", addr); setCode("");
    setTrack(t); setErr(NOERR); setView("code"); setWait(60); toTop();
    return true;
  }

  /* Track A, screen 1: goals chosen */
  function chooseDone() {
    if (!picked.length) { setErr({ ...NOERR, goal: "Choose one so we know what to set up." }); return firstTile.current?.focus(); }
    store.set("rec_picked", picked); setTrack("new"); go("details");
  }

  /* Track A, screen 2: details, then code */
  async function detailsDone(e: React.FormEvent) {
    e.preventDefault();
    const addr = email.trim().toLowerCase();
    const bad: [keyof typeof NOERR, string, React.RefObject<HTMLInputElement>][] = [];
    if (!me.first.trim()) bad.push(["first", "Please enter your first name.", r.first]);
    if (!me.last.trim()) bad.push(["last", "Please enter your last name.", r.last]);
    if (!phoneOk(me.phone)) bad.push(["phone", "Enter a 10-digit phone number, or leave it blank.", r.phone]);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) bad.push(["email", "Enter a valid email address.", r.email]);
    if (bad.length) {
      setErr({ ...NOERR, ...Object.fromEntries(bad.map(([k, m]) => [k, m])) });
      return bad[0][2].current?.focus();
    }
    const digits = phoneDigits(me.phone);
    try { localStorage.setItem(SIGNUP_KEY, JSON.stringify({ first: me.first.trim(), last: me.last.trim(), phone: digits ? digits.slice(-10) : "", sms: !!(digits && me.sms), t: Date.now() })); } catch { /* private mode */ }
    await sendCode(addr, "new");
  }

  /* Track B: returning, email only */
  async function returningDone(e: React.FormEvent) {
    e.preventDefault();
    const addr = returnEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) { setErr({ ...NOERR, email: "Enter a valid email address." }); return r.ret.current?.focus(); }
    setErr(NOERR);
    await sendCode(addr, "returning");
  }

  async function verify(e?: React.FormEvent, value?: string) {
    e?.preventDefault();
    const token = (value ?? code).replace(/\D/g, "");
    if (token.length < OTP_LENGTH) return setErr((x) => ({ ...x, code: "Enter the code from your email." }));
    setBusy(true); setErr((x) => ({ ...x, code: "" }));
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      setErr((x) => ({ ...x, code: "That code is incorrect or has expired. Check it or send a new one." }));
      setBusy(false); r.code.current?.focus(); return;
    }
    if (track === "new") store.del("rec_picked");
    window.location.href = track === "new" && !staff && goalsParam ? goUrl : safeNext;
  }

  /* ---------- Confirm code (both tracks) ---------- */
  if (view === "code")
    return (
      <div className="stack">
        {!staff && track === "new" && <Steps at={3} />}
        <H ref={heading} tabIndex={-1}>Check your email</H>
        <p className="lead">We sent a sign-in code to <b>{email}</b>. Enter it below. You can also tap the link in the same email.</p>
        <form className="card" onSubmit={verify} noValidate>
          <label className="f" htmlFor="code" style={{ marginTop: 0 }}>Sign-in code <span className="hint">Type the whole code from your email, then tap the button.</span></label>
          <input
            id="code" ref={r.code} className="codebox" type="text" inputMode="numeric" pattern="[0-9]*"
            autoComplete="one-time-code" maxLength={10} placeholder="Enter code" autoFocus value={code}
            onChange={(ev) => {
              const v = ev.target.value.replace(/\D/g, "");
              const pasted = v.length - code.length > 1; // a paste or auto-fill adds many digits at once
              setCode(v); setErr((x) => ({ ...x, code: "" }));
              if (!busy && ((pasted && v.length >= OTP_LENGTH) || (OTP_EXACT && v.length === OTP_EXACT))) verify(undefined, v);
            }}
          />
          <p className="err" role="alert">{err.code}</p>
          <button className="btn" disabled={busy}>{busy ? "Confirming…" : track === "new" && !staff ? "Confirm and continue" : "Sign in"}</button>
          <p className="fine">
            Nothing yet? Check spam or promotions.{" "}
            <button className="linkbtn" type="button" disabled={busy || wait > 0} onClick={() => sendCode(email, track)}>
              {wait > 0 ? `Send a new code (${wait}s)` : "Send a new code"}
            </button>{" · "}
            <button className="linkbtn" type="button" onClick={() => { setCode(""); go(staff ? "home" : track === "new" ? "details" : "home"); }}>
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
        <form className="card" onSubmit={(e) => { e.preventDefault(); const a = email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a)) return setErr({ ...NOERR, email: "Enter a valid email address." }); sendCode(a, "returning"); }} noValidate>
          <label className="f" htmlFor="email" style={{ marginTop: 0 }}>Email</label>
          <input id="email" ref={r.email} type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
            spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="err" role="alert">{err.email}</p>
          <button className="btn" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in code"}</button>
        </form>
      </div>
    );

  /* ---------- Track A, screen 2: about you ---------- */
  if (view === "details")
    return (
      <div className="stack">
        <Steps at={2} />
        <H ref={heading} tabIndex={-1}>Tell us about you</H>
        <p className="lead">
          You&apos;re opening a file to{" "}
          <b>{picked.map((g) => GOAL_TEXT[g].label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}</b>.{" "}
          <button className="linkbtn" type="button" onClick={() => go("home")}>Change</button>
        </p>
        <form className="card" onSubmit={detailsDone} noValidate>
          <div className="row">
            <label className="f" htmlFor="p_first" style={{ marginTop: 0 }}>First name
              <input id="p_first" ref={r.first} className={err.first ? "bad" : ""} autoComplete="given-name" autoFocus value={me.first} onChange={(e) => { setMe({ ...me, first: e.target.value }); setErr((x) => ({ ...x, first: "" })); }} />
              <span className="err" role="alert" style={{ display: "block" }}>{err.first}</span>
            </label>
            <label className="f" htmlFor="p_last" style={{ marginTop: 0 }}>Last name
              <input id="p_last" ref={r.last} className={err.last ? "bad" : ""} autoComplete="family-name" value={me.last} onChange={(e) => { setMe({ ...me, last: e.target.value }); setErr((x) => ({ ...x, last: "" })); }} />
              <span className="err" role="alert" style={{ display: "block" }}>{err.last}</span>
            </label>
          </div>
          <label className="f" htmlFor="email">Email
            <input id="email" ref={r.email} className={err.email ? "bad" : ""} type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
              spellCheck={false} placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr((x) => ({ ...x, email: "" })); }} />
            <span className="err" role="alert" style={{ display: "block" }}>{err.email}</span>
          </label>
          <label className="f" htmlFor="p_phone">Mobile phone <span className="hint">Optional</span>
            <input id="p_phone" ref={r.phone} className={err.phone ? "bad" : ""} type="tel" inputMode="tel" autoComplete="tel" placeholder="(301) 555-0123"
              value={me.phone} onChange={(e) => { setMe({ ...me, phone: formatPhoneInput(e.target.value) }); setErr((x) => ({ ...x, phone: "" })); }} />
            <span className="err" role="alert" style={{ display: "block" }}>{err.phone}</span>
          </label>
          {phoneDigits(me.phone).length > 0 && (
            <label className="check">
              <input type="checkbox" checked={me.sms} onChange={(e) => setMe({ ...me, sms: e.target.checked })} />
              <span>{SMS_TEXT}</span>
            </label>
          )}
          <button className="btn" disabled={busy}>{busy ? "Sending code…" : "Email me a sign-in code"}</button>
          <p className="fine">
            We&apos;ll email you a code to confirm it&apos;s you. No password needed. {legal()}
          </p>
        </form>
        <button className="linkbtn" type="button" onClick={() => go("home")}>← Back</button>
      </div>
    );

  /* ---------- Agent page: just the get-started card, tied to that agent ---------- */
  if (agent)
    return (
      <div className="stack">
        <section className="card track" aria-labelledby="h-new">
          <h2 id="h-new">Get started with {agent.first}</h2>
          <p className="muted small">What would you like to do first? Choose one. You can add more anytime.</p>
          <div className="tiles" role="group" aria-labelledby="h-new">
            {GOAL_ORDER.map((g, i) => (
              <button key={g} ref={i === 0 ? firstTile : undefined} type="button"
                className={"tile" + (GOAL_TEXT[g].accent ? " acc" : "")} aria-pressed={picked.includes(g)} onClick={() => toggle(g)}>
                <GoalIcon k={g} /><b>{GOAL_TEXT[g].campaign}</b><span>{GOAL_TEXT[g].promise}</span><em className="cta">{GOAL_TEXT[g].cta} &rarr;</em>
              </button>
            ))}
          </div>
          <p className="err" role="alert">{err.goal}</p>
          <button className="btn" type="button" onClick={chooseDone} style={{ marginTop: 6 }}>Get started with {agent.first}</button>
          <p className="fine">Free, with no password and no obligation. {legal()}</p>
        </section>
        <p className="fine" style={{ textAlign: "center" }}>Already a client? <a href="/">Sign in</a></p>
      </div>
    );

  /* ---------- Home: two tracks on one page ---------- */
  return (
    <div className="stack">
      <p className="eyebrow">Free · No password · No obligation</p>
      <h1 ref={heading} tabIndex={-1}>Your Real Estate Needs. Your Real Estate Connection.</h1>
      <p className="lead"><b>One account. One local team. Every real estate need.</b></p>
      <p className="lead">
        Whether you&apos;re buying your first home, selling a property, finding a rental, exploring financing or renting out an
        investment property, <a href="https://rec.homes/">REC.Homes</a> gives you a personalized plan and a dedicated local team to help
        you move forward.
      </p>
      <p className="lead">
        Create your free real estate account, explore your options, review your documents and manage your progress, all in one place.
      </p>
      <p className="muted small" style={{ margin: "4px 0 0" }}>Serving Maryland, Washington, DC and Northern Virginia.</p>

      <section className="card track" aria-labelledby="h-new">
        <h2 id="h-new">New here? Start with your goal</h2>
        <p className="muted small">What would you like to do first? Choose one. You can add more anytime.</p>
        <div className="tiles" role="group" aria-labelledby="h-new">
          {GOAL_ORDER.map((g, i) => (
            <button key={g} ref={i === 0 ? firstTile : undefined} type="button"
              className={"tile" + (GOAL_TEXT[g].accent ? " acc" : "")} aria-pressed={picked.includes(g)} onClick={() => toggle(g)}>
              <GoalIcon k={g} /><b>{GOAL_TEXT[g].campaign}</b><span>{GOAL_TEXT[g].promise}</span><em className="cta">{GOAL_TEXT[g].cta} &rarr;</em>
            </button>
          ))}
        </div>
        <p className="err" role="alert">{err.goal}</p>
        <button className="btn" type="button" onClick={chooseDone} style={{ marginTop: 6 }}>{picked[0] ? GOAL_TEXT[picked[0]].cta : "Get started"}</button>
      </section>
      <p className="lead" style={{ textAlign: "center", fontWeight: 600 }}>Your goals. Your timeline. Your real estate connection.</p>

      <section className="card track" id="signin" style={{ scrollMarginTop: 12 }} aria-labelledby="h-ret">
        <h2 id="h-ret">Already have an account? Sign in</h2>
        <form onSubmit={returningDone} noValidate>
          {googleOn && (
            <>
              <button type="button" className="btn ghost" style={{ marginTop: 10 }} onClick={google} disabled={busy}>Continue with Google</button>
              <p className="fine" style={{ textAlign: "center" }}>or</p>
            </>
          )}
          <label className="f" htmlFor="ret_email">Email</label>
          <input id="ret_email" ref={r.ret} className={err.email ? "bad" : ""} type="email" inputMode="email" autoComplete="email"
            autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={returnEmail}
            onChange={(e) => setReturnEmail(e.target.value)} aria-invalid={!!err.email} />
          <p className="err" role="alert">{err.email}</p>
          <button className="btn ghost" disabled={busy}>{busy ? "Sending code…" : "Email me a sign-in code"}</button>
        </form>
        <p className="fine">We&apos;ll email you a code. No password needed. {legal()}</p>
      </section>
    </div>
  );
}

function legal() {
  const privacy = process.env.NEXT_PUBLIC_PRIVACY_URL, terms = process.env.NEXT_PUBLIC_TERMS_URL;
  return (
    <>
      By continuing you agree to our{" "}
      {terms ? <a href={terms} target="_blank" rel="noopener">Terms</a> : "Terms"} and{" "}
      {privacy ? <a href={privacy} target="_blank" rel="noopener">Privacy Policy</a> : "Privacy Policy"} and to be contacted
      about your real estate goals. You choose how we reach you, and you can change it anytime.
    </>
  );
}
