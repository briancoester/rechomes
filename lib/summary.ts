import { journey, hasValue, money, visible } from "@/lib/framework";
import { displayPhone } from "@/lib/phone";

/** Joins picked values. Places already contain commas ("Bethesda, MD"), so those are separated with semicolons. */
export const joinList = (a: unknown[]): string => { const x = a.map(String); return x.join(x.some((v) => v.includes(", ")) ? "; " : ", "); };

/** "What the client told us", as [label, value] pairs in the order the intake asked. Used by emails. */
export function answerFacts(journeyKey: string, data: Record<string, any> | null | undefined): [string, string][] {
  const d = data ?? {};
  const out: [string, string][] = [];
  for (const s of journey(journeyKey).steps) {
    for (const f of s.fields) {
      if (f.t === "head" || !visible(f, d) || !hasValue(d[f.k])) continue;
      const v = d[f.k];
      const display = Array.isArray(v) ? joinList(v)
        : v && typeof v === "object" ? Object.entries(v).map(([k, val]) => `${k}: ${val}`).join(" · ")
        : f.t === "money" ? money(v) || String(v) : String(v);
      out.push([f.l.replace(/\?$/, ""), display]);
    }
  }
  return out;
}

export const contactFacts = (o: { first_name: string | null; last_name: string | null; email: string; phone: string | null; sms_consent: boolean }): [string, string][] => {
  const name = [o.first_name, o.last_name].filter((x) => x && x !== "Friend").join(" ");
  return [
    ...(name ? [["Name", name] as [string, string]] : []),
    ["Email", o.email],
    ...(o.phone ? [["Phone", displayPhone(o.phone)] as [string, string], ["OK to text", o.sms_consent ? "Yes" : "No"] as [string, string]] : []),
  ];
};
