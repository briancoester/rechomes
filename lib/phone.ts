/** Phone helpers. Numbers are stored as plain digits and shown as (000) 000-0000. */
export const phoneDigits10 = (s?: string | null) => {
  let d = (s || "").replace(/\D/g, "");
  if (d.length > 10 && d[0] === "1") d = d.slice(1);
  return d.slice(0, 10);
};

/** For typing: formats as you go, e.g. "(240) 277-2900". */
export function formatPhoneInput(s: string): string {
  const d = phoneDigits10(s);
  if (!d) return "";
  if (d.length < 4) return `(${d}`;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** For showing a saved number anywhere. Leaves odd values (not 10 digits) alone. */
export const displayPhone = (s?: string | null) => {
  const d = phoneDigits10(s);
  return d.length === 10 ? formatPhoneInput(d) : s || "";
};
