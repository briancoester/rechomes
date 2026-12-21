const KEEP_UPPER = new Set(["NE", "NW", "SE", "SW", "PO", "US", "MD", "DC", "VA", "PA", "DE", "WV", "NC"]);
const SMALL = new Set(["of", "and", "the"]);

/** "9841 WASHINGTONIAN BLVD #200" -> "9841 Washingtonian Blvd #200". Leaves already-mixed-case text alone. */
export function tidy(text: unknown): string {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!s || s !== s.toUpperCase()) return s;          // only fix ALL CAPS entries
  return s.split(" ").map((w, i) => {
    const bare = w.replace(/[.,]/g, "");
    if (KEEP_UPPER.has(bare)) return w;
    if (/^#?\d/.test(w)) return /^\d+(ST|ND|RD|TH)$/i.test(w) ? w.toLowerCase() : w;
    if (i > 0 && SMALL.has(w.toLowerCase())) return w.toLowerCase();
    return w.charAt(0) + w.slice(1).toLowerCase();
  }).join(" ");
}

/** Two clean lines: "9841 Washingtonian Blvd #200" and "Gaithersburg, MD 20878". */
export function addressLines(d: { street?: unknown; unit?: unknown; city?: unknown; state?: unknown; zip?: unknown }) {
  let line1 = tidy(d.street);
  const unit = tidy(d.unit);
  if (unit && !line1.toLowerCase().includes(unit.toLowerCase().replace(/^(apt|unit|#)\s*/i, ""))) line1 += `, ${/^(apt|unit|ste|suite|#)/i.test(unit) ? unit : `#${unit}`}`;
  const city = tidy(d.city); const state = String(d.state ?? "").trim().toUpperCase(); const zip = String(d.zip ?? "").trim();
  const line2 = [city && (state ? `${city},` : city), state, zip].filter(Boolean).join(" ");
  return { line1, line2 };
}
