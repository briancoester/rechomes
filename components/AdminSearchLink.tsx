"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** The MLS-generated search link for a buy or rent client. It never changes, so it is saved once and shared. */
export default function AdminSearchLink({ fileId, link, sharedAt, clientName, rent }: { fileId: string; link: string | null; sharedAt: string | null; clientName: string; rent: boolean }) {
  const router = useRouter();
  const [url, setUrl] = useState(link ?? "");
  const [share, setShare] = useState(true);
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [ok, setOk] = useState("");
  async function go(body: any, tag: string, msg: string) {
    setBusy(tag); setErr(""); setOk("");
    const r = await fetch("/api/admin/search-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, ...body }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setErr(j.error ?? "That didn't save.");
    setOk(msg); router.refresh();
  }
  const changed = url.trim() !== (link ?? "");
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>MLS search link</h2>
      <p className="muted small" style={{ margin: 0 }}>The link from the MLS for {clientName}&apos;s {rent ? "rental" : "home"} search. It doesn&apos;t change, so save it once. Sharing posts it in their messages, emails it, and shows it in their portal.</p>
      <label className="f">Search link<input type="url" inputMode="url" placeholder="https://matrix.brightmls.com/…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={share} onChange={(e) => setShare(e.target.checked)} /> Share with {clientName} (message and email)</label>
      <div className="actions">
        <button type="button" className="btn" disabled={!url.trim() || busy === "save" || (!changed && !share)} onClick={() => go({ action: "save", url, share }, "save", share ? "Saved and shared." : "Saved.")}>
          {busy === "save" ? "Saving…" : share ? (link && !changed ? "Share again" : "Save and share") : "Save"}</button>
        {link && <a className="btn ghost" href={link} target="_blank" rel="noopener noreferrer">Open the search</a>}
        {link && <button type="button" className="btn ghost" disabled={busy === "rm"} onClick={() => confirm("Remove this link from the file?") && go({ action: "remove" }, "rm", "Removed.")}>Remove</button>}
      </div>
      {sharedAt && <p className="muted small" style={{ margin: 0 }}>Last shared {new Date(sharedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.</p>}
      {ok && <p className="ok" role="status" style={{ margin: 0 }}>{ok}</p>}
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}
