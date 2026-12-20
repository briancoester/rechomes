import type { MetadataRoute } from "next";
import { SITE } from "@/lib/agent";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/agent"], disallow: ["/admin", "/portal", "/file", "/start", "/welcome", "/go", "/api", "/staff", "/invite", "/auth", "/checkin"] }],
    sitemap: `${SITE()}/sitemap.xml`,
  };
}
