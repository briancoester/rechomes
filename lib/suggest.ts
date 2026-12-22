/** Turns what a buyer has already told us into "what matters most" ideas that fit their situation. */
const num = (v: unknown) => { const m = String(v ?? "").match(/\d+/); return m ? Number(m[0]) : 0; };
const priceHigh = (v: unknown): number => {           // "$450,000 – $500,000" -> 500000, "$3,000,000+" -> 3000000
  const nums = (String(v ?? "").match(/\$[\d,]+/g) ?? []).map((x) => Number(x.replace(/[$,]/g, "")));
  return nums.length ? Math.max(...nums) : 0;
};

const BY_TYPE: Record<string, string[]> = {
  "Single-family": ["Yard", "Fenced yard", "Garage", "Driveway parking", "Finished basement", "Quiet street", "Pool", "Acreage"],
  "Townhouse": ["Garage", "Low HOA", "Low-maintenance exterior", "Community amenities", "Off-street parking", "Walkable"],
  "Condo": ["Low HOA", "Elevator", "Secure entry", "Assigned parking", "Balcony", "Walkable", "Pet friendly"],
  "55+ Senior Community": ["Single level", "No stairs", "Clubhouse and amenities", "Low-maintenance exterior", "Near healthcare", "Low HOA", "Walkable", "Active social community"],
  "Multi-family": ["Rental income", "Separate utilities", "Owner-occupant financing", "Updated units", "Strong rental area"],
  "Manufactured": ["Own the land", "Low lot rent", "Newer model", "Good park rules", "Move-in ready"],
  "Land": ["Utilities available", "Road access", "Septic or perc approved", "Zoned for my plans", "Flat or buildable", "Acreage"],
};

export const ALL_MUST = ["Garage", "Yard", "Single level", "Finished basement", "Updated kitchen", "Good schools", "Near transit", "Low HOA", "Pool", "Acreage", "Move-in ready", "Fixer-upper is fine", "Home office space", "Pet friendly"];

export function mustHaveSuggestions(d: Record<string, any>): { picks: string[]; rest: string[]; summary: string } {
  const types: string[] = Array.isArray(d.propTypes) ? d.propTypes : [];
  const beds = num(d.beds); const hi = priceHigh(d.price); const t = String(d.timeline ?? "");
  const sugg: string[] = [];
  const add = (...xs: string[]) => xs.forEach((x) => { if (!sugg.includes(x)) sugg.push(x); });

  for (const ty of types) add(...(BY_TYPE[ty] ?? []));
  if (beds >= 3) add("Good schools", "Yard", "Safe neighborhood");
  if (beds >= 4) add("Room to grow", "Home office space", "Finished basement");
  if (beds && beds <= 2) add("Walkable", "Low maintenance", "Near transit");
  if (hi && hi <= 300000) add("Fixer-upper is fine", "Low HOA", "Move-in ready");
  if (hi >= 750000) add("Updated kitchen", "Primary suite", "Privacy", "Pool");
  if (/^Less than 3/.test(t)) add("Move-in ready", "Quick closing");
  else if (/12|24/.test(t)) add("Fixer-upper is fine", "New construction");
  if (String(d.firstTime) === "Yes") add("Move-in ready", "Low monthly costs", "Low HOA");
  if (/Excellent|Very good|Good/.test(String(d.credit))) { /* no change: strong credit does not narrow what matters */ }
  if (Array.isArray(d.areas) && d.areas.length) add("Commute I can live with");
  if (!sugg.length) add(...ALL_MUST.slice(0, 8));

  const picks = sugg.slice(0, 14);
  const selected: string[] = Array.isArray(d.mustHaves) ? d.mustHaves : [];
  const rest = Array.from(new Set([...ALL_MUST, ...selected])).filter((x) => !picks.includes(x));

  const bits: string[] = [];
  if (beds) bits.push(`${beds}${/\+/.test(String(d.beds)) ? "+" : ""}-bedroom`);
  if (types.length) bits.push(types.length > 2 ? "home" : types.join(" or ").toLowerCase());
  const lead = bits.length ? bits.join(" ") : "";
  const tail = [d.price && d.price !== "Not sure" ? `around ${String(d.price).replace(/ – .*?(\$)/, " to $1")}` : "", t && t !== "Not sure" ? `in ${t.toLowerCase()}` : ""].filter(Boolean).join(", ");
  return { picks, rest, summary: [lead, tail].filter(Boolean).join(" ") };
}
