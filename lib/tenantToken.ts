import crypto from "crypto";
const DAY = 86_400_000;
const secret = () => process.env.CHECKIN_SECRET || process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-secret";
const b64 = (s: string) => Buffer.from(s).toString("base64url");

/** A signed link for one rental-property file that can only be used to open a service request. Good for a year. */
export function signTenant(fileId: string, days = 365) {
  const body = b64(JSON.stringify({ f: fileId, p: "tenant", e: Date.now() + days * DAY }));
  return `${body}.${crypto.createHmac("sha256", secret()).update(body).digest("base64url")}`;
}
export function verifyTenant(token: string): string | null {
  const [body, sig] = (token || "").split(".");
  if (!body || !sig) return null;
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const j = JSON.parse(Buffer.from(body, "base64url").toString()); return j.p === "tenant" && j.e > Date.now() && typeof j.f === "string" ? j.f : null; } catch { return null; }
}
