import { supabaseAdmin } from "@/lib/supabase/server";

export const SITE = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://my.rec.homes").replace(/\/$/, "");
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;
export const TEAM_ROLES = ["agent", "loan_officer", "staff", "admin"];

export type PublicAgent = {
  id: string; slug: string; first_name: string; last_name: string | null; role: string;
  title: string | null; tagline: string | null; bio: string | null; photo_path: string | null;
  brokerage: string | null; license_number: string | null; service_areas: string[]; specialties: string[];
  languages: string[]; years_experience: number | null; public_phone: string | null; public_email: string | null;
  social: Record<string, string>; updated_at?: string;
};

const COLS = "id, slug, first_name, last_name, role, title, tagline, bio, photo_path, brokerage, license_number, service_areas, specialties, languages, years_experience, public_phone, public_email, social, updated_at";

export const fullName = (a: { first_name: string; last_name: string | null }) => [a.first_name, a.last_name].filter(Boolean).join(" ");

export function photoUrl(path?: string | null) {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  return path && base ? `${base}/storage/v1/object/public/agent-photos/${path}` : null;
}

export const phoneDisplay = (p?: string | null) => {
  const d = (p || "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || "";
};

/** Published, active team members only. Uses the server key with an explicit column list, so nothing private can leak. */
export async function getPublicAgent(slug: string): Promise<PublicAgent | null> {
  if (!SLUG_RE.test(slug.toLowerCase())) return null;
  const { data } = await supabaseAdmin().from("profiles").select(COLS)
    .ilike("slug", slug).eq("public_profile", true).eq("active", true).in("role", TEAM_ROLES).maybeSingle();
  return (data as PublicAgent | null) ?? null;
}

export async function listPublicAgents(): Promise<PublicAgent[]> {
  const { data } = await supabaseAdmin().from("profiles").select(COLS)
    .eq("public_profile", true).eq("active", true).in("role", TEAM_ROLES).not("slug", "is", null).order("first_name");
  return (data as PublicAgent[]) ?? [];
}

export const roleLabel = (r: string) => (r === "loan_officer" ? "Loan officer" : r === "agent" ? "Real estate agent" : "Real estate professional");
