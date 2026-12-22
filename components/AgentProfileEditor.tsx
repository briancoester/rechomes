"use client";
import { useRef, useState } from "react";
import { formatPhoneInput } from "@/lib/phone";
import { useRouter } from "next/navigation";

export type EditorProfile = {
  id: string; first_name: string; last_name: string | null; role: string; title: string | null; tagline: string | null;
  bio: string | null; photo_path: string | null; brokerage: string | null; license_number: string | null;
  service_areas: string[]; specialties: string[]; languages: string[]; years_experience: number | null;
  public_phone: string | null; public_email: string | null; social: Record<string, string>;
  slug: string | null; public_profile: boolean;
};

const SOCIALS: [string, string][] = [
  ["website", "Website"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"], ["tiktok", "TikTok"], ["x", "X"], ["zillow", "Zillow profile"],
];
const suggest = (p: EditorProfile) => `${p.first_name}${p.last_name ?? ""}`.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 38);

/** Shrinks a photo in the browser so pages stay fast: max 900px, JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("resize"))), "image/jpeg", 0.86));
}

export default function AgentProfileEditor({ p, site, photo }: { p: EditorProfile; site: string; photo: string | null }) {
  const router = useRouter();
  const [v, setV] = useState({
    first_name: p.first_name ?? "", last_name: p.last_name ?? "",
    slug: p.slug ?? suggest(p), public_profile: p.public_profile, title: p.title ?? "", tagline: p.tagline ?? "", bio: p.bio ?? "",
    brokerage: p.brokerage ?? "Real Estate Connection", license_number: p.license_number ?? "",
    service_areas: p.service_areas.join(", "), specialties: p.specialties.join(", "), languages: p.languages.join(", "),
    years_experience: p.years_experience == null ? "" : String(p.years_experience),
    public_phone: formatPhoneInput(p.public_phone ?? ""), public_email: p.public_email ?? "", social: p.social ?? {},
  });
  const [img, setImg] = useState(photo);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(p.slug);
  const [copied, setCopied] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (k: string, val: any) => setV((x) => ({ ...x, [k]: val }));
  const url = `${site}/agent/${(saved || v.slug).toLowerCase()}`;
  const live = !!saved && p.public_profile;

  const checks: [string, boolean][] = [
    ["Photo", !!img], ["Short headline", v.tagline.trim().length > 10], ["About you (at least 200 characters)", v.bio.trim().length >= 200],
    ["Areas you serve", v.service_areas.trim().length > 0], ["A way to reach you (phone or email)", !!(v.public_phone.trim() || v.public_email.trim())],
    ["License number", !!v.license_number.trim()],
  ];
  const done = checks.filter((c) => c[1]).length;

  async function save(publish = v.public_profile) {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/admin/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...v, public_profile: publish, id: p.id }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: j.error || "We couldn't save that." });
    set("public_profile", publish); setSaved(j.slug);
    setMsg({ ok: true, t: publish ? "Saved. Your page is live." : "Saved. Your page is not public yet." });
    router.refresh();
  }

  async function upload(f?: File) {
    if (!f) return;
    setBusy(true); setMsg(null);
    try {
      const blob = await shrink(f);
      const fd = new FormData(); fd.append("file", new File([blob], "photo.jpg", { type: "image/jpeg" })); fd.append("id", p.id);
      const r = await fetch("/api/admin/profile/photo", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Upload failed");
      setImg(URL.createObjectURL(blob)); setMsg({ ok: true, t: "Photo saved." });
    } catch (e: any) { setMsg({ ok: false, t: e.message || "We couldn't use that photo." }); }
    setBusy(false); if (file.current) file.current.value = "";
  }

  async function removePhoto() {
    setBusy(true);
    await fetch(`/api/admin/profile/photo?id=${p.id}`, { method: "DELETE" });
    setImg(null); setBusy(false);
  }

  return (
    <div className="stack">
      <div className="card stack">
        <h2 style={{ margin: 0 }}>{live ? "Your page is live" : "Your page is not public yet"}</h2>
        <p className="small" style={{ margin: 0, wordBreak: "break-all" }}>{url}</p>
        <div className="actions" style={{ flexWrap: "wrap" }}>
          <button className="btn ghost sm" type="button" onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            {copied ? "Copied" : "Copy link"}
          </button>
          {live && <a className="btn ghost sm" href={url} target="_blank" rel="noopener">View page</a>}
          {live && <a className="btn ghost sm" href={`/agent/${saved}/qr?size=1600`} download={`${saved}-qr.png`}>Download QR code</a>}
        </div>
        {live && (
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/agent/${saved}/qr?size=240`} width={120} height={120} alt={`QR code for ${url}`} />
            <p className="muted small" style={{ margin: 0, maxWidth: 360 }}>
              Print it on a card, yard sign or flyer. Scans are counted as <b>qr</b> in your sign-up sources.
            </p>
          </div>
        )}
        <label className="check" style={{ marginTop: 6 }}>
          <input type="checkbox" checked={v.public_profile} onChange={(e) => set("public_profile", e.target.checked)} />
          <span><b>Make my page public.</b> Search engines can find it and anyone with the link can start with me.</span>
        </label>
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Photo</h2>
        <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          {img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={img} alt="Your headshot" width={110} height={110} style={{ borderRadius: "50%", objectFit: "cover" }} />
            : <div aria-hidden style={{ width: 110, height: 110, borderRadius: "50%", background: "var(--line)", display: "grid", placeItems: "center", fontSize: 36 }}>{p.first_name[0]}</div>}
          <div className="stack" style={{ gap: 6 }}>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} />
            <div className="actions">
              <button className="btn ghost sm" type="button" disabled={busy} onClick={() => file.current?.click()}>{img ? "Change photo" : "Upload photo"}</button>
              {img && <button className="linkbtn" type="button" disabled={busy} onClick={removePhoto}>Remove</button>}
            </div>
            <p className="muted small" style={{ margin: 0 }}>A friendly, well-lit headshot with a plain background works best. Square is ideal.</p>
          </div>
        </div>
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Page details</h2>
        <label className="f">Your web address
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
            <span className="muted small">{site.replace(/^https?:\/\//, "")}/agent/</span>
            <input style={{ flex: 1, minWidth: 140 }} value={v.slug} autoCapitalize="none" spellCheck={false} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
          </div>
          <span className="hint">Letters, numbers and dashes. Changing it later breaks links and QR codes already shared.</span>
        </label>
        <div className="row">
          <label className="f">First name<input value={v.first_name} onChange={(e) => set("first_name", e.target.value)} autoComplete="off" /></label>
          <label className="f">Last name<input value={v.last_name} onChange={(e) => set("last_name", e.target.value)} autoComplete="off" /></label>
        </div>
        <div className="row">
          <label className="f">Title<input value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="Broker, Realtor®" /></label>
          <label className="f">Years of experience <span className="hint">optional</span><input inputMode="numeric" value={v.years_experience} onChange={(e) => set("years_experience", e.target.value.replace(/\D/g, ""))} /></label>
        </div>
        <label className="f">Headline <span className="hint">One line under your name. {v.tagline.length}/140</span>
          <input maxLength={140} value={v.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Helping Maryland, DC and Virginia families buy, sell and finance with confidence" />
        </label>
        <label className="f">About you <span className="hint">Write the way you talk. Who you help, how you work, why clients stay. {v.bio.length}/2500</span>
          <textarea rows={7} maxLength={2500} value={v.bio} onChange={(e) => set("bio", e.target.value)} />
        </label>
        <label className="f">Areas you serve <span className="hint">Separate with commas</span>
          <input value={v.service_areas} onChange={(e) => set("service_areas", e.target.value)} placeholder="Bethesda MD, Washington DC, Arlington VA" />
        </label>
        <label className="f">Specialties <span className="hint">Separate with commas</span>
          <input value={v.specialties} onChange={(e) => set("specialties", e.target.value)} placeholder="First-time buyers, Down-payment assistance, Investors" />
        </label>
        <label className="f">Languages <span className="hint">Separate with commas</span>
          <input value={v.languages} onChange={(e) => set("languages", e.target.value)} placeholder="English, Spanish" />
        </label>
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Contact and credentials</h2>
        <p className="muted small" style={{ margin: 0 }}>Only what you enter here is shown publicly. Your sign-in email and personal phone stay private.</p>
        <div className="row">
          <label className="f">Public phone<input type="tel" inputMode="tel" value={v.public_phone} onChange={(e) => set("public_phone", formatPhoneInput(e.target.value))} placeholder="(301) 555-0123" /></label>
          <label className="f">Public email<input type="email" value={v.public_email} onChange={(e) => set("public_email", e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="f">Brokerage<input value={v.brokerage} onChange={(e) => set("brokerage", e.target.value)} /></label>
          <label className="f">License number <span className="hint">Shown on your page, as the law expects</span><input value={v.license_number} onChange={(e) => set("license_number", e.target.value)} /></label>
        </div>
        <details>
          <summary className="small">Social and website links <span className="muted">(optional)</span></summary>
          <div className="stack" style={{ marginTop: 8 }}>
            {SOCIALS.map(([k, l]) => (
              <label className="f" key={k}>{l}
                <input inputMode="url" autoCapitalize="none" value={v.social[k] ?? ""} onChange={(e) => set("social", { ...v.social, [k]: e.target.value })} placeholder="https://" />
              </label>
            ))}
          </div>
        </details>
      </div>

      <div className="card stack">
        <h2 style={{ margin: 0 }}>Page checklist <span className="muted small">{done} of {checks.length}</span></h2>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {checks.map(([l, ok]) => <li key={l} className="small" style={{ color: ok ? "inherit" : "var(--muted)" }}>{ok ? "✓" : "○"} {l}</li>)}
        </ul>
        <p className="muted small" style={{ margin: 0 }}>A complete page looks more trustworthy to clients and gives search engines more to work with.</p>
      </div>

      <p className={msg?.ok ? "ok" : "err"} role="status" style={{ margin: 0 }}>{msg?.t}</p>
      <div className="actions" style={{ position: "sticky", bottom: 8 }}>
        <button className="btn" disabled={busy} onClick={() => save()}>{busy ? "Saving…" : "Save page"}</button>
      </div>
    </div>
  );
}
