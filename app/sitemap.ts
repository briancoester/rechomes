import type { MetadataRoute } from "next";
import { SITE, listPublicAgents } from "@/lib/agent";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const agents = await listPublicAgents().catch(() => []);
  return [
    { url: `${SITE()}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE()}/agent`, changeFrequency: "weekly", priority: 0.8 },
    ...agents.map((a) => ({ url: `${SITE()}/agent/${a.slug}`, lastModified: a.updated_at ? new Date(a.updated_at) : undefined, changeFrequency: "monthly" as const, priority: 0.7 })),
  ];
}
