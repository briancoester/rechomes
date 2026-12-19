import { NextResponse, type NextRequest } from "next/server";
import { getMe, landingFor } from "@/lib/auth";

/** One door in: send each person to where they belong. Staff to /admin, clients to /portal. */
export async function GET(req: NextRequest) {
  const me = await getMe();
  const origin = new URL(req.url).origin;
  if (!me) return NextResponse.redirect(`${origin}/`);
  return NextResponse.redirect(`${origin}${landingFor(me.role)}`);
}
