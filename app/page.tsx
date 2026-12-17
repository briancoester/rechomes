"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

function signInCallback() {
  const next = new URLSearchParams(window.location.search).get("next") || "/portal";
  const callback = new URL("/auth/callback", window.location.origin);
  callback.searchParams.set("next", next);
  return callback.href;
}

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const supabase = supabaseBrowser();

  async function google() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: signInCallback(), queryParams: { access_type: "offline", prompt: "consent" } },
    });
    if (error) { setErr(error.message); setBusy(false); }
  }

  async function magicLink(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter a valid email address.");
    setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: signInCallback(), shouldCreateUser: true },
    });
    setBusy(false);
    error ? setErr(error.message) : setSent(true);
  }

  if (sent)
    return (
      <div className="stack">
        <h1>Check your email</h1>
        <p className="muted">
          We sent a sign-in link to {email}. Open it on this device and you&apos;re in — no password to remember.
        </p>
      </div>
    );

  return (
    <div className="stack">
      <h1>One place for everything you&apos;re doing with real estate.</h1>
      <p className="muted">
        Buying, selling, renting, financing, or listing an investment property. Your information,
        your documents, and your team, together in one account.
      </p>

      <button className="btn ghost" onClick={google} disabled={busy}>
        Continue with Google
      </button>

      <p className="muted small" style={{ textAlign: "center" }}>or</p>

      <form onSubmit={magicLink}>
        <label className="f">
          Email
          <input
            type="email" value={email} autoComplete="email" inputMode="email"
            onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
          />
        </label>
        <p className="err">{err}</p>
        <button className="btn" disabled={busy}>Email me a sign-in link</button>
      </form>

      <p className="disclaim">
        By continuing you agree to our terms and to be contacted about your real estate goals.
        You choose how we reach you, and you can change it anytime.
      </p>
    </div>
  );
}
