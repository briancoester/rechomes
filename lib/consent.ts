/** Exact text shown beside the text-message consent box. It is stored with the consent, so keep one copy. */
export const SMS_TEXT =
  "By providing a telephone number and submitting this form you are consenting to be contacted by Real Estate Connection via SMS text message. Message and Data Rates may apply. You can STOP messaging by sending STOP and get more help by sending HELP.";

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
