"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Passwordless sign-in with a 6-digit code. A code is typed, not clicked, so it cannot be
 * "used up" by an email scanner that pre-opens links, and it works from any device.
 * `staff` pages never create new accounts — staff are invited from the admin portal.
 */
export default function SignIn({ staff = false, next }: { staff?: boolean; next?: string }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const supabase = supabaseBrowser();
  const googleOn = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === "true";

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/go";

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function google() {
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, queryParams: { access_type: "offline", prompt: "consent" } },
    });
    if (error) { setErr(error.message); setBusy(false); }
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    const addr = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(addr)) return setErr("Enter a valid email address.");
    setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithOtp({
      email: addr, options: { shouldCreateUser: !staff },
    });
    setBusy(false);
    if (error) {
      setErr(staff && /not allowed|signups/i.test(error.message)
        ? "That email isn't set up for team access. Ask your admin to invite you."
        : error.message);
      return;
    }
    setEmail(addr); setStage("code"); setWait(30);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setErr("Enter the code from your email.");
    setBusy(true); setErr("");
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) { setErr("That code didn't work. Check it, or send a new one."); setBusy(false); return; }
    window.location.href = safeNext;
  }

  if (stage === "code")
    return (
      <div className="stack">
        <h1>Enter your code</h1>
        <p className="muted">We emailed a sign-in code to {email}. It can take a minute to arrive.</p>
        <form onSubmit={verify}>
          <label className="f">
            Code
            <input
              value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric"
              autoComplete="one-time-code" placeholder="123456" maxLength={10} autoFocus
              style={{ letterSpacing: ".3em", fontSize: "1.3rem", textAlign: "center" }}
            />
          </label>
          <p className="err">{err}</p>
          <button className="btn" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
        </form>
        <div className="actions" style={{ marginTop: 6 }}>
          <button className="btn ghost sm" type="button" disabled={busy || wait > 0} onClick={() => sendCode()}>
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
          <button className="btn ghost sm" type="button" onClick={() => { setStage("email"); setCode(""); setErr(""); }}>
            Use a different email
          </button>
        </div>
      </div>
    );

  return (
    <div className="stack">
      {staff ? (
        <>
          <h1>Team sign-in</h1>
          <p className="muted">For Real Estate Connection admins, staff, and agents. Use the email your admin invited.</p>
        </>
      ) : (
        <>
          <p className="eyebrow">my.rec.homes</p>
          <h1>Your real estate needs. Your real estate connection.</h1>
          <p className="lede">
            REC.Homes can help you buy, sell, rent or finance real estate in Maryland, DC and Virginia.
            When it comes to your real estate needs, we are your real estate connection.
          </p>
          <div className="chips-row" aria-hidden="true">
            <span>Buy</span><span>Sell</span><span>Rent</span><span>Finance</span>
          </div>
          <h2 className="getstarted">Get started</h2>
          <p className="muted small">Enter your email and we&apos;ll send you a simple sign-in code. No password needed.</p>
        </>
      )}

      {googleOn && (
        <>
          <button className="btn ghost" onClick={google} disabled={busy}>Continue with Google</button>
          <p className="muted small" style={{ textAlign: "center" }}>or</p>
        </>
      )}

      <form onSubmit={sendCode}>
        <label className="f">
          Email
          <input
            type="email" value={email} autoComplete="email" inputMode="email"
            onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
          />
        </label>
        <p className="err">{err}</p>
        <button className="btn" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in code"}</button>
      </form>

      {!staff && (
        <p className="disclaim">
          By continuing you agree to our terms and to be contacted about your real estate goals.
          You choose how we reach you, and you can change it anytime.
        </p>
      )}
    </div>
  );
}
