export const usd = (n: number, cents = true) => {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return v < 0 ? `-$${s}` : `$${s}`;
};
export const dateText = (iso: string) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
};

/** "$400,000 – $450,000" -> 425000.  "Under $100,000" -> 80000.  "$1,000,000+" -> 1100000.  Anything else -> 0. */
export function midpoint(text: unknown): number {
  const s = String(text ?? "");
  const nums = (s.match(/\d[\d,]*/g) ?? []).map((x) => Number(x.replace(/,/g, "")));
  if (!nums.length) return 0;
  if (/under/i.test(s)) return Math.round(nums[0] * 0.8 / 1000) * 1000;
  if (/\+/.test(s) || nums.length === 1) return Math.round(nums[0] * 1.1 / 1000) * 1000;
  return Math.round((nums[0] + nums[1]) / 2 / 1000) * 1000;
}

export function stateFrom(v: unknown): "MD" | "DC" | "VA" {
  const s = JSON.stringify(v ?? "");
  const hits = [["MD", s.search(/\bMD\b|Maryland/)], ["DC", s.search(/\bDC\b|District of Columbia|Washington, DC/)], ["VA", s.search(/\bVA\b|Virginia/)]]
    .filter((h) => (h[1] as number) >= 0).sort((a, b) => (a[1] as number) - (b[1] as number));
  return (hits[0]?.[0] as any) ?? "MD";
}
