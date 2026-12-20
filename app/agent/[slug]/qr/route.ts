import QRCode from "qrcode";
import { getPublicAgent, SITE } from "@/lib/agent";

/** Print-ready QR code for an agent's page. /agent/<slug>/qr (PNG) or ?format=svg. Add ?size=1200 for posters. */
export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const a = await getPublicAgent(params.slug);
  if (!a) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const url = `${SITE()}/agent/${a.slug}?utm_source=qr&utm_medium=print&utm_campaign=agent_${a.slug}`;
  const opts = { errorCorrectionLevel: "M" as const, margin: 4, color: { dark: "#0B2545", light: "#FFFFFF" } };
  if (u.searchParams.get("format") === "svg") {
    const svg = await QRCode.toString(url, { ...opts, type: "svg" });
    return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600" } });
  }
  const size = Math.min(Math.max(parseInt(u.searchParams.get("size") || "800", 10) || 800, 200), 2400);
  const png = await QRCode.toBuffer(url, { ...opts, width: size });
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png", "cache-control": "public, max-age=3600",
      "content-disposition": `inline; filename="${a.slug}-qr.png"`,
    },
  });
}
