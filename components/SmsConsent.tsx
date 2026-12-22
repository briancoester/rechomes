"use client";
import { SMS_TEXT } from "@/lib/consent";

/** Yes / No text-message permission, shown once a mobile number is typed. Defaults to Yes. */
export default function SmsConsent({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="f" role="group" aria-labelledby="sms_q">
      <span id="sms_q" style={{ display: "block", fontWeight: 600 }}>Can we text you?</span>
      <div className="chips" style={{ marginTop: 6 }}>
        <button type="button" className="chip" aria-pressed={value} onClick={() => onChange(true)}>Yes</button>
        <button type="button" className="chip" aria-pressed={!value} onClick={() => onChange(false)}>No</button>
      </div>
      <p className="fine" style={{ margin: "8px 0 0" }}>{SMS_TEXT}</p>
    </div>
  );
}
