"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Doc = { id: string; folder: string; name: string; storage_path: string; created_at: string };

export default function Documents({
  fileId, folders, docs,
}: { fileId: string; folders: [string, string, string][]; docs: Doc[] }) {
  const [msg, setMsg] = useState("");
  const [folder, setFolder] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const supabase = supabaseBrowser();

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setMsg(`Uploading ${files.length} file${files.length > 1 ? "s" : ""}…`);

    const saved: string[] = [];
    for (const f of files) {
      // Path starts with the file id — that is what the storage policy checks.
      const path = `${fileId}/${crypto.randomUUID()}-${f.name}`;
      const { error } = await supabase.storage.from("documents").upload(path, f);
      if (error) { setMsg(`${f.name} didn't upload. ${error.message}`); continue; }
      await supabase.from("documents").insert({
        file_id: fileId, folder, name: f.name, storage_path: path,
        content_type: f.type, size_bytes: f.size,
      });
      saved.push(f.name);
      setMsg("");
    }
    if (saved.length)
      fetch("/api/documents/notify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId, names: saved }),
      }).catch(() => {});
    if (input.current) input.current.value = "";
    router.refresh();
  }

  async function open(path: string) {
    const { data } = await supabase.storage.from("documents").createSignedUrl(path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <>
      <h2>Documents</h2>
      <p className="muted small">Everything for this file in one place. You and your agent both add to it.</p>
      {msg && <p className="err" role="status">{msg}</p>}
      <input ref={input} type="file" multiple hidden onChange={upload} />
      <div style={{ marginTop: 8 }}>
        {folders.map(([name, why, who]) => {
          const mine = docs.filter((d) => d.folder === name);
          return (
            <details className="folder" key={name}>
              <summary>
                <span>{name}</span>
                <span className={`count ${mine.length ? "has" : ""}`}>
                  {mine.length || (who === "agent" ? "Agent adds" : "Add")}
                </span>
              </summary>
              <div style={{ paddingBottom: 14 }}>
                <p className="muted small">{why}</p>
                {mine.length > 0 && (
                  <ul className="files">
                    {mine.map((d) => (
                      <li key={d.id}>
                        <a href="#" onClick={(e) => { e.preventDefault(); open(d.storage_path); }}>{d.name}</a>
                        <span className="muted small">
                          {new Date(d.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <button className="btn ghost sm"
                  onClick={() => { setFolder(name); input.current?.click(); }}>
                  {mine.length ? "Add another" : "Upload"}
                </button>
              </div>
            </details>
          );
        })}
      </div>
      <p className="disclaim">Stored privately. Only you, your collaborators, and your assigned team can open these.</p>
    </>
  );
}
