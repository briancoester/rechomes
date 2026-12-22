import type { Metadata } from "next";
import TenantRequestForm from "@/components/TenantRequestForm";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyTenant } from "@/lib/tenantToken";
import { addressLines } from "@/lib/address";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Request service · My.REC.Homes", robots: { index: false, follow: false } };

/** Opened from the link a property manager sends a tenant. Nothing is saved until they send the form. */
export default async function TenantPage({ params }: { params: { token: string } }) {
  const fileId = verifyTenant(params.token);
  const db = supabaseAdmin();
  const { data: f } = fileId ? await db.from("files").select("id, journey, status, data").eq("id", fileId).single() : { data: null };
  if (!f || f.journey !== "listing" || f.status === "lost")
    return <div className="stack"><h1>This link has expired</h1><p className="lead">Ask your property manager for a new link, or call us.</p></div>;
  const { data: t } = await db.from("tenants").select("name, email, phone").eq("file_id", f.id).is("deleted_at", null).order("is_primary", { ascending: false }).limit(1);
  const lines = addressLines((f as any).data ?? {});
  const p = t?.[0];
  return (
    <div className="stack">
      <h1>Request service</h1>
      <p className="lead">{lines.line1 ? `For ${[lines.line1, lines.line2].filter(Boolean).join(", ")}. ` : ""}Tell us what you need and our team will follow up.</p>
      <TenantRequestForm token={params.token} defaults={{ name: p?.name ?? "", email: p?.email ?? "", phone: p?.phone && p.phone.length === 10 ? `(${p.phone.slice(0, 3)}) ${p.phone.slice(3, 6)}-${p.phone.slice(6)}` : p?.phone ?? "" }} />
    </div>
  );
}
