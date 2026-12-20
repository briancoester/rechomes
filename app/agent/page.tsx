import Link from "next/link";
import type { Metadata } from "next";
import { SITE, fullName, listPublicAgents, photoUrl, roleLabel } from "@/lib/agent";

export const metadata: Metadata = {
  metadataBase: new URL(SITE()),
  title: { absolute: "Real Estate Agents in Maryland, DC & Virginia | REC.Homes" },
  description: "Meet the Real Estate Connection team. Choose an agent and start buying, selling, renting or financing with a simple online file.",
  alternates: { canonical: `${SITE()}/agent` },
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default async function Agents() {
  const agents = await listPublicAgents().catch(() => []);
  return (
    <div className="stack">
      <h1>Meet our agents</h1>
      <p className="lead">Real Estate Connection helps people buy, sell, rent and finance in Maryland, DC and Virginia. Choose someone to work with.</p>
      {agents.length === 0 && <p className="muted">Agent pages are coming soon.</p>}
      {agents.map((a) => {
        const img = photoUrl(a.photo_path);
        return (
          <Link key={a.id} href={`/agent/${a.slug}`} className="card agentrow">
            {img
              // eslint-disable-next-line @next/next/no-img-element
              ? <img className="avatar sm" src={img} width={72} height={72} alt={fullName(a)} loading="lazy" />
              : <div className="avatar sm ph" aria-hidden="true">{a.first_name[0]}</div>}
            <div>
              <h2 style={{ fontSize: "1.1rem" }}>{fullName(a)}</h2>
              <p className="muted small" style={{ margin: 0 }}>{a.title || roleLabel(a.role)}{a.service_areas.length ? ` · ${a.service_areas.slice(0, 3).join(", ")}` : ""}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
