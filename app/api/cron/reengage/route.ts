import { NextResponse } from "next/server";
import { reengageDueFiles } from "@/lib/reengage";
import { checkinDueFiles } from "@/lib/checkin";
import { tourInvitesDue } from "@/lib/tours";
import { dripDue } from "@/lib/drip";
import { renewalsDue } from "@/lib/renewal";

/** Called once a day by the Netlify scheduled function. Guarded by CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const woke = await reengageDueFiles();
  const checkins = await checkinDueFiles();
  const tours = await tourInvitesDue();
  const lessons = await dripDue();
  const renewals = await renewalsDue();
  return NextResponse.json({ ok: true, woke, checkins, tours, lessons, renewals });
}
