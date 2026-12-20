/** Exact text shown beside the text-message consent box. It is stored with the consent, so keep one copy. */
export const SMS_TEXT =
  "Yes, text me about my real estate goals. Msg & data rates may apply. Reply STOP to opt out. Consent is not a condition of any purchase, sale or service.";

/** Details typed on the get-started page, held on this device until the first sign-in finishes. */
export const SIGNUP_KEY = "rec_signup";
export const SIGNUP_MAX_AGE_MS = 2 * 60 * 60 * 1000;
export type PendingSignup = { first: string; last: string; phone: string; sms: boolean; t: number };

export function readPendingSignup(): PendingSignup | null {
  try {
    const v = JSON.parse(localStorage.getItem(SIGNUP_KEY) || "null") as PendingSignup | null;
    if (!v || !v.first || !v.last || Date.now() - v.t > SIGNUP_MAX_AGE_MS) return null;
    return v;
  } catch { return null; }
}
export const clearPendingSignup = () => { try { localStorage.removeItem(SIGNUP_KEY); } catch { /* ignore */ } };
export const phoneDigits = (s: string) => s.replace(/\D/g, "");
export const phoneOk = (s: string) => { const d = phoneDigits(s); return !s || d.length === 10 || (d.length === 11 && d[0] === "1"); };
