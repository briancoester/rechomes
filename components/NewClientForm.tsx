"use client";
import { useState } from "react";
import { formatPhoneInput } from "@/lib/phone";
import { useRouter } from "next/navigation";
import { JOURNEYS, JOURNEY_KEYS } from "@/lib/framework";

export default function NewClientForm() {
  const router = useRouter();
  const [f, setF] = useState({
    firstName: "", lastName: "", email: "", phone: "",
    journey: "", street: "", city: "", state: "", zip: "", note: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ inviteUrl: string; fileNumber: string | null; emailed: boolean } | null>(null);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit() {
    if (!f.firstName.trim() || !/^\S+@\S+\.\S+$/.test(f.email))
      return setErr("A first name and a valid email are required.");
    setBusy(true); setErr("");

    // Anything staff already knows is prefilled, so the client doesn't retype it.
    const prefill: Record<string, string> = {};
    if (f.street) prefill.street = f.street;
    if (f.city) prefill.city = f.city;
    if (f.state) prefill.state = f.state.toUpperCase();
    if (f.zip) prefill.zip = f.zip;

    const res = await fetch("/api/admin/invite", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, journey: f.journey || null, prefill }),
    });
    const json = await res.json().catch(() => ({ error: "The server isn't fully set up yet (a required key is missing). Tell your admin to add the Supabase service key in Netlify." }));
    setBusy(false);
    if (!res.ok) return setErr(json.error ?? "Could not set that up.");
    setDone({ inviteUrl: json.inviteUrl, fileNumber: json.fileNumber, emailed: json.emailed });
  }

  if (done)
    return (
      <div className="stack">
        <h1>{f.firstName} is set up</h1>
        <div className="card">
          <span className="status done">
            {done.emailed ? "Invite emailed" : "Invite created — email not configured yet"}
          </span>
          {done.fileNumber && <p style={{ marginTop: 8 }}>File {done.fileNumber} is open and waiting for them.</p>}
          <p className="muted small" style={{ marginTop: 10 }}>
            Their link, if you want to text it or read it to them:
          </p>
          <p className="small" style={{ wordBreak: "break-all" }}>{done.inviteUrl}</p>
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={() => { setDone(null); setF({ ...f, firstName: "", lastName: "", email: "", phone: "", street: "", city: "", zip: "", note: "" }); }}>
            Set up another
          </button>
          <button className="btn" onClick={() => router.push("/admin")}>Back to files</button>
        </div>
      </div>
    );

  return (
    <div className="stack">
      <h1>Add a file</h1>
      <p className="muted">
        We create their account, open a file if you pick a journey, and email them a link that
        signs them straight in. No password for them to create.
      </p>

      <div className="row">
        <label className="f">First name<input value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></label>
        <label className="f">Last name<input value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></label>
      </div>
      <label className="f">Email<span className="hint">Where the invite goes, and how they sign in</span>
        <input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
      <label className="f">Mobile phone
        <input type="tel" inputMode="tel" autoComplete="tel" placeholder="(301) 555-0123" value={f.phone} onChange={(e) => set("phone", formatPhoneInput(e.target.value))} /></label>

      <label className="f">Journey<span className="hint">Opens the file now. Leave blank and they choose themselves.</span>
        <select value={f.journey} onChange={(e) => set("journey", e.target.value)}>
          <option value="">They&apos;ll choose</option>
          {JOURNEY_KEYS.map((k) => <option key={k} value={k}>{JOURNEYS[k].label}</option>)}
        </select>
      </label>

      {(f.journey === "sell" || f.journey === "listing") && (
        <>
          <label className="f">Property address<span className="hint">Prefilled for them, so they don&apos;t retype it</span>
            <input value={f.street} onChange={(e) => set("street", e.target.value)} /></label>
          <div className="row3">
            <label className="f">City<input value={f.city} onChange={(e) => set("city", e.target.value)} /></label>
            <label className="f">State<input maxLength={2} value={f.state} onChange={(e) => set("state", e.target.value)} /></label>
            <label className="f">ZIP<input inputMode="numeric" maxLength={5} value={f.zip} onChange={(e) => set("zip", e.target.value)} /></label>
          </div>
        </>
      )}

      <label className="f">A line for the invite email<span className="hint">Optional. Written as you, in your voice.</span>
        <textarea value={f.note} onChange={(e) => set("note", e.target.value)}
          placeholder="Great talking with you today — here's where we'll keep everything." /></label>

      <p className="err">{err}</p>
      <div className="actions">
        <button className="btn ghost" onClick={() => router.push("/admin")}>Cancel</button>
        <button className="btn" onClick={submit} disabled={busy}>
          {busy ? "Setting up…" : "Create and send invite"}
        </button>
      </div>
    </div>
  );
}
