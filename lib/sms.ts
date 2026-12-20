import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Text messages through Twilio. Sends only when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM
 * are set; otherwise the text is logged so nothing breaks. Callers must check the client's SMS consent first.
 * Every attempt is written to email_log (kind prefixed "sms_") so the office can see it.
 */
export async function sendSms(p: { to: string; body: string; fileId?: string | null; kind: string }) {
  const digits = (p.to || "").replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return false;
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: tok, TWILIO_FROM: from } = process.env;
  let status: "sent" | "failed" | "logged" = "logged";
  if (sid && tok && from) {
    try {
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: { Authorization: "Basic " + Buffer.from(`${sid}:${tok}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ To: `+1${digits}`, From: from, Body: p.body }).toString(),
      });
      status = r.ok ? "sent" : "failed";
      if (!r.ok) console.error("sms failed", r.status, await r.text());
    } catch (e) { console.error("sms error", e); status = "failed"; }
  } else console.log("[sms not sent, Twilio not configured]", digits, p.body);
  try {
    await supabaseAdmin().from("email_log").insert({ kind: `sms_${p.kind}`, file_id: p.fileId ?? null, recipient: digits, subject: p.body.slice(0, 200), status });
  } catch { /* logging must never break a send */ }
  return status === "sent";
}
