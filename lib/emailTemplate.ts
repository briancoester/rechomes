/**
 * Branded email layout for My.REC.Homes. One spec in, matching HTML and plain text out.
 * Table layout and inline styles only: that is what email clients reliably render.
 */

const C = {
  plate: "#3B4656", harbor: "#0B63B8", harborSoft: "#E6F0FA", brass: "#E8710A", gold: "#F58220",
  goldSoft: "#FEF1E3", ink: "#1B2430", muted: "#5F6B7E", paper: "#F2F4F7", line: "#DCE1E8", ok: "#6B778A",
  navy: "#0A4A8F", glow: "#FFB066", haze: "#CFE3F7", dim: "#B4BDCB",
};
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://my.rec.homes").replace(/\/$/, "");

export type Spec = {
  preheader: string;
  eyebrow: string;
  headline: string;
  sub?: string;
  greeting?: string;
  paragraphs?: string[];
  badge?: { label: string; value: string };
  list?: { title: string; items: string[] };
  quote?: string;
  facts?: [string, string][];
  stepsTitle?: string;
  steps?: string[];
  cta?: { label: string; url: string };
  searchLinkLabel?: string;      // names the search button, e.g. "Homes to tour"
  searchLink?: string | null;   // the client's live MLS search (buy and rent emails)
  services?: boolean;       // the Buy / Sell / Rent / Finance strip (client emails)
  audience?: "client" | "team";
  /** Marketing / education emails: the assigned professional's card, unsubscribe link and mailing address. */
  agent?: { name: string; title?: string | null; tagline?: string | null; phone?: string | null; email?: string | null; photo?: string | null; url?: string | null };
  unsubscribeUrl?: string;
  address?: string;
  fineprint?: string;
};

const wordmark = (size: number) =>
  `<span style="font-family:${SANS};font-size:${size}px;font-weight:bold;color:#ffffff;letter-spacing:0.2px;">my.<span style="color:${C.glow};">rec</span>.homes</span>`;
const logo = () => `<img src="${site()}/rec-homes-logo.png" width="170" alt="rec.homes" style="display:block;width:170px;height:auto;border:0;">`;

function services(): string {
  const tiles: [string, string, string, string, string][] = [
    ["Buy", "Find the right home, and the financing to match.", C.harbor, "buy", "Start buying"],
    ["Sell", "Know your number. List with confidence.", C.brass, "sell", "Start selling"],
    ["Rent", "Find a rental, or put yours to work.", C.ok, "rent", "Start renting"],
    ["Finance", "Pre-approval and down-payment help.", C.navy, "finance", "Get financing"],
  ];
  const cell = ([title, line, color, key, cta]: (typeof tiles)[number]) => `
    <td width="50%" valign="top" style="padding:6px;">
      <table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" style="height:100%;background:#ffffff;border:1px solid ${C.line};border-top:4px solid ${color};border-radius:10px;">
        <tr><td valign="top" style="padding:14px 14px 16px;font-family:${SANS};">
          <div style="font-family:${SERIF};font-size:19px;font-weight:bold;color:${C.ink};">${title}</div>
          <div style="font-size:13px;line-height:1.45;color:${C.muted};margin:4px 0 10px;">${line}</div>
          <a href="${site()}/start/${key}" style="font-size:13px;font-weight:bold;color:${color === C.brass ? "#B85A06" : color};text-decoration:none;">${cta} &rarr;</a>
        </td></tr>
      </table>
    </td>`;
  return `
  <tr><td style="background:${C.paper};padding:26px 26px 20px;border-top:1px solid ${C.line};">
    <div style="font-family:${SANS};font-size:11px;letter-spacing:2px;font-weight:bold;color:${C.brass};text-transform:uppercase;text-align:center;">One home base</div>
    <div style="font-family:${SERIF};font-size:22px;font-weight:bold;color:${C.ink};text-align:center;margin:4px 0 14px;">Buy. Sell. Rent. Finance.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>${cell(tiles[0])}${cell(tiles[1])}</tr>
      <tr>${cell(tiles[2])}${cell(tiles[3])}</tr>
    </table>
  </td></tr>`;
}

export function renderEmail(s: Spec): { html: string; text: string } {
  const team = s.audience === "team";

  const body: string[] = [];
  if (s.greeting) body.push(`<p style="margin:0 0 14px;font-size:17px;color:${C.ink};">${esc(s.greeting)}</p>`);
  for (const p of s.paragraphs ?? [])
    body.push(`<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${C.ink};">${esc(p)}</p>`);

  if (s.badge)
    body.push(`
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;"><tr>
      <td style="background:${C.goldSoft};border:1px solid ${C.gold};border-radius:10px;padding:10px 18px;font-family:${SANS};">
        <div style="font-size:11px;letter-spacing:1.5px;font-weight:bold;color:#B85A06;text-transform:uppercase;">${esc(s.badge.label)}</div>
        <div style="font-family:${SERIF};font-size:24px;font-weight:bold;color:${C.ink};">${esc(s.badge.value)}</div>
      </td></tr></table>`);

  if (s.quote)
    body.push(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;"><tr>
      <td style="background:${C.harborSoft};border-left:4px solid ${C.harbor};border-radius:0 10px 10px 0;padding:16px 18px;font-family:${SERIF};font-size:17px;line-height:1.55;color:${C.ink};font-style:italic;">&ldquo;${esc(s.quote)}&rdquo;</td>
    </tr></table>`);

  if (s.list)
    body.push(`
    <div style="font-family:${SANS};font-size:12px;letter-spacing:1.5px;font-weight:bold;color:${C.harbor};text-transform:uppercase;margin:6px 0 8px;">${esc(s.list.title)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
      ${s.list.items.map((i) => `<tr><td style="padding:9px 12px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:15px;color:${C.ink};"><span style="color:${C.harbor};font-weight:bold;">&#10003;</span>&nbsp; ${esc(i)}</td></tr>`).join("")}
    </table>`);

  if (s.facts?.length)
    body.push(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border:1px solid ${C.line};border-radius:10px;">
      ${s.facts.map(([k, v]) => `<tr><td width="34%" style="padding:10px 14px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};font-weight:bold;">${esc(k)}</td><td style="padding:10px 14px;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:15px;color:${C.ink};">${esc(v)}</td></tr>`).join("")}
    </table>`);

  if (s.steps?.length)
    body.push(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;background:${C.harborSoft};border-radius:12px;"><tr><td style="padding:18px 18px 8px;">
      <div style="font-family:${SANS};font-size:12px;letter-spacing:1.5px;font-weight:bold;color:${C.harbor};text-transform:uppercase;margin-bottom:12px;">${esc(s.stepsTitle ?? "What happens next")}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${s.steps.map((t, i) => `<tr>
        <td width="40" valign="top" style="padding:0 0 12px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="28" height="28" align="center" style="background:${C.gold};border-radius:14px;color:${C.ink};font-family:${SANS};font-size:14px;font-weight:bold;line-height:28px;">${i + 1}</td></tr></table></td>
        <td valign="top" style="padding:3px 0 12px;font-family:${SANS};font-size:15px;line-height:1.5;color:${C.ink};">${esc(t)}</td></tr>`).join("")}
      </table>
    </td></tr></table>`);

  if (s.cta)
    body.push(`
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 6px;"><tr>
      <td align="center" style="background:${C.gold};border-bottom:3px solid ${C.brass};border-radius:10px;">
        <a href="${esc(s.cta.url)}" style="display:inline-block;padding:15px 32px;font-family:${SANS};font-size:16px;font-weight:bold;color:${C.plate};text-decoration:none;">${esc(s.cta.label)} &rarr;</a>
      </td></tr></table>
    <p style="margin:12px 0 0;font-family:${SANS};font-size:12px;color:${C.muted};word-break:break-all;">Button not working? Paste this link into your browser:<br><a href="${esc(s.cta.url)}" style="color:${C.harbor};">${esc(s.cta.url)}</a></p>`);

  if (s.searchLink)
    body.push(`
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0 4px;border:1px solid ${C.line ?? "#dfe3e8"};border-radius:10px;"><tr><td style="padding:12px 16px;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.ink};">
      <b>${esc(s.searchLinkLabel ?? "Your live search")}</b><br>New listings show up on their own. <a href="${esc(s.searchLink)}" style="color:${C.harbor};font-weight:bold;">${s.searchLinkLabel ? "Open your search" : "See rentals and homes that match"} &rarr;</a>
    </td></tr></table>`);

  if (s.agent) {
    const a = s.agent;
    const nm = a.url ? `<a href="${esc(a.url)}" style="color:${C.ink};text-decoration:none;">${esc(a.name)}</a>` : esc(a.name);
    body.push(`
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0;border-top:1px solid ${C.line};"><tr>
      ${a.photo ? `<td width="76" valign="top" style="padding:18px 14px 0 0;"><img src="${esc(a.photo)}" width="64" height="64" alt="${esc(a.name)}" style="display:block;width:64px;height:64px;border-radius:32px;object-fit:cover;border:0;"></td>` : ""}
      <td valign="top" style="padding:18px 0 0;font-family:${SANS};">
        <div style="font-size:11px;letter-spacing:1.5px;font-weight:bold;color:${C.brass};text-transform:uppercase;">Your ${a.title ? esc(a.title.toLowerCase()) : "guide"}</div>
        <div style="font-family:${SERIF};font-size:18px;font-weight:bold;margin:2px 0;">${nm}</div>
        ${a.tagline ? `<div style="font-size:13px;line-height:1.45;color:${C.muted};margin-bottom:4px;">${esc(a.tagline)}</div>` : ""}
        <div style="font-size:13px;line-height:1.6;color:${C.ink};">${[a.phone ? esc(a.phone) : "", a.email ? `<a href="mailto:${esc(a.email)}" style="color:${C.harbor};">${esc(a.email)}</a>` : "", a.url ? `<a href="${esc(a.url)}" style="color:${C.harbor};">View profile</a>` : ""].filter(Boolean).join(" &nbsp;&middot;&nbsp; ")}</div>
      </td></tr></table>`);
  }

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${esc(s.headline)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(s.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 14px rgba(28,43,51,.10);">
    <tr><td style="background:#ffffff;padding:16px 28px;border-bottom:1px solid ${C.line};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td>${logo()}</td>
        <td align="right" style="font-family:${SANS};">
          <div style="font-size:10px;letter-spacing:1.5px;color:${C.muted};text-transform:uppercase;">${team ? "Team alert" : "Client portal"}</div>
          <div style="font-size:15px;font-weight:bold;color:${C.harbor};margin-top:2px;">my.<span style="color:${C.gold};">rec</span>.homes</div>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="background:${C.harbor};border-top:4px solid ${C.brass};padding:${team ? "26px 28px 24px" : "38px 28px 34px"};">
      <div style="font-family:${SANS};font-size:12px;letter-spacing:2.5px;font-weight:bold;color:${C.glow};text-transform:uppercase;">${esc(s.eyebrow)}</div>
      <div style="font-family:${SERIF};font-size:${team ? 26 : 34}px;line-height:1.15;font-weight:bold;color:#ffffff;margin-top:10px;">${esc(s.headline)}</div>
      ${s.sub ? `<div style="font-family:${SANS};font-size:16px;line-height:1.5;color:${C.haze};margin-top:12px;">${esc(s.sub)}</div>` : ""}
    </td></tr>
    <tr><td style="padding:30px 30px 26px;font-family:${SANS};">${body.join("")}</td></tr>
    ${s.services && !team ? services() : ""}
    <tr><td style="background:${C.plate};padding:22px 28px;font-family:${SANS};">
      <div>${wordmark(16)}</div>
      <div style="font-size:12px;line-height:1.6;color:${C.dim};margin-top:8px;">Real Estate Connection &middot; Equal Housing Opportunity<br>${team ? "You get these alerts because you're on the Real Estate Connection team." : "Questions? Message your team any time from your portal."}${s.address ? `<br>${esc(s.address)}` : ""}${s.fineprint ? `<br>${esc(s.fineprint)}` : ""}</div>
      <div style="font-size:12px;margin-top:8px;"><a href="${site()}/privacy" style="color:${C.glow};text-decoration:none;">Privacy</a> &nbsp;&middot;&nbsp; <a href="${site()}/terms" style="color:${C.glow};text-decoration:none;">Terms</a>${s.unsubscribeUrl ? ` &nbsp;&middot;&nbsp; <a href="${esc(s.unsubscribeUrl)}" style="color:${C.glow};text-decoration:none;">Unsubscribe</a>` : ""}</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const t: string[] = [s.headline.toUpperCase(), ""];
  if (s.sub) t.push(s.sub, "");
  if (s.greeting) t.push(s.greeting, "");
  for (const p of s.paragraphs ?? []) t.push(p, "");
  if (s.badge) t.push(`${s.badge.label}: ${s.badge.value}`, "");
  if (s.quote) t.push(`"${s.quote}"`, "");
  if (s.list) t.push(s.list.title + ":", ...s.list.items.map((i) => `  - ${i}`), "");
  if (s.facts?.length) t.push(...s.facts.map(([k, v]) => `${k}: ${v}`), "");
  if (s.steps?.length) t.push((s.stepsTitle ?? "What happens next") + ":", ...s.steps.map((x, i) => `  ${i + 1}. ${x}`), "");
  if (s.cta) t.push(`${s.cta.label}: ${s.cta.url}`, "");
  if (s.searchLink) t.push(`Your live search (new listings show up on their own): ${s.searchLink}`, "");
  if (s.agent) t.push("--", [s.agent.name, s.agent.title, s.agent.phone, s.agent.email, s.agent.url].filter(Boolean).join(" | "), "");
  if (s.services && !team) t.push("Buy. Sell. Rent. Finance. All in one place: " + site(), "");
  t.push("Real Estate Connection", "Equal Housing Opportunity");
  if (s.address) t.push(s.address);
  if (s.fineprint) t.push(s.fineprint);
  if (s.unsubscribeUrl) t.push(`Unsubscribe: ${s.unsubscribeUrl}`);
  return { html, text: t.join("\n") };
}
