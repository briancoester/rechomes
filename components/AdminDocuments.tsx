"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Doc = { id: string; folder: string; name: string; created_at: string };

/**
 * Staff documents: upload straight into a folder, then send what you choose to the client by email
 * (and text, if they agreed to texts). Everything stays in the client's file.
 */
export default function AdminDocuments({
  fileId, folders, docs, quick, canText, clientName,
}: { fileId: string; folders: string[]; docs: Doc[]; quick: string[]; canText: boolean; clientName: string }) {
  const router = useRouter();
  const supabase = supabaseBrowser();
  const input = useRef<HTMLInputElement>(null);
  const [folder, setFolder] = useState(quick[0] ?? folders[0] ?? "Other");
  const [sel, setSel] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState("");

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setBusy("up"); setStatus(null);
    const added: string[] = [];
    for (const f of files) {
      setMsg(`Uploading ${f.name}…`);
      const path = `${fileId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\- ]/g, "_")}`;
      const { error } = await supabase.storage.from("documents").upload(path, f);
      if (error) { setStatus({ ok: false, t: `${f.name} didn't upload. ${error.message}` }); continue; }
      const { data, error: e2 } = await supabase.from("documents").insert({
        file_id: fileId, folder, name: f.name, storage_path: path, content_type: f.type, size_bytes: f.size,
      }).select("id").single();
      if (e2 || !data) { setStatus({ ok: false, t: `${f.name} uploaded but couldn't be saved.` }); continue; }
      added.push(data.id);
    }
    setMsg(""); setBusy("");
    if (added.length) { setSel((x) => [...x, ...added]); setStatus({ ok: true, t: `${added.length} file${added.length > 1 ? "s" : ""} added to ${folder}. Ready to send.` }); }
    if (input.current) input.current.value = "";
    router.refresh();
  }

  async function open(id: string) {
    const { data: d } = await supabase.from("documents").select("storage_path").eq("id", id).single();
    if (!d) return;
    const { data } = await supabase.storage.from("documents").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  async function send() {
    setBusy("send"); setStatus(null);
    const r = await fetch("/api/admin/deliver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId, docIds: sel, message: note }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setStatus({ ok: false, t: j.error || "That didn't go through." });
    setSel([]); setNote("");
    setStatus({ ok: true, t: `Sent to ${clientName} by email${canText ? " and text" : ""}, and posted in their file.` });
    router.refresh();
  }

  const toggle = (id: string) => setSel((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  const pick = (name: string) => { setFolder(name); input.current?.click(); };

  return (
    <div className="stack">
      <h2>Documents</h2>
      <input ref={input} type="file" multiple hidden onChange={upload} />
      {quick.length > 0 && (
        <div>
          <p className="muted small" style={{ margin: 0 }}>Tap to upload straight into the right folder.</p>
          <div className="actions" style={{ flexWrap: "wrap", marginTop: 6 }}>
            {quick.map((q) => <button key={q} className="btn ghost sm" disabled={!!busy} onClick={() => pick(q)}>+ {q}</button>)}
          </div>
        </div>
      )}
      <div className="row" style={{ alignItems: "end" }}>
        <label className="f" style={{ marginTop: 0 }}>Other folder
          <select value={folder} onChange={(e) => setFolder(e.target.value)}>
            {folders.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <button className="btn ghost" disabled={!!busy} onClick={() => input.current?.click()}>Upload to {folder}</button>
      </div>
      {msg && <p className="muted small" role="status" style={{ margin: 0 }}>{msg}</p>}

      {docs.length === 0 ? <p className="muted">Nothing uploaded yet.</p> : (
        <ul className="files">
          {docs.map((d) => (
            <li key={d.id} style={{ alignItems: "center" }}>
              <label style={{ display: "flex", gap: 10, alignItems: "center", flex: 1, minWidth: 0 }}>
                <input type="checkbox" style={{ width: 22, height: 22, minHeight: 0, margin: 0 }} checked={sel.includes(d.id)} onChange={() => toggle(d.id)} aria-label={`Select ${d.name}`} />
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{d.name}<br /><span className="muted small">{d.folder}</span></span>
              </label>
              <button className="linkbtn" onClick={() => open(d.id)}>Open</button>
            </li>
          ))}
        </ul>
      )}

      {sel.length > 0 && (
        <div className="card" style={{ background: "var(--harbor-soft)" }}>
          <b>Send {sel.length} document{sel.length > 1 ? "s" : ""} to {clientName}</b>
          <p className="small" style={{ margin: "4px 0" }}>
            They get an email with a link to their file{canText ? " and a text message" : ""}. {canText ? "" : "No text, because they haven't agreed to texts."}
          </p>
          <label className="f" style={{ marginTop: 6 }}>Add a message <span className="hint">Optional. Appears in the email.</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Here's your market analysis. Call me with any questions." />
          </label>
          <button className="btn" style={{ marginTop: 10 }} disabled={busy === "send"} onClick={send}>{busy === "send" ? "Sending…" : `Send to ${clientName}`}</button>
        </div>
      )}
      <p className={status?.ok ? "ok" : "err"} role="status" style={{ margin: 0 }}>{status?.t}</p>
    </div>
  );
}
