import { isTourJourney } from "@/lib/tourStages";
import Link from "next/link";
import type { Metadata } from "next";
import TourPicker from "@/components/TourPicker";
import { supabaseAdmin } from "@/lib/supabase/server";
import { dayLabel, todayET, tourDays, verifyTour } from "@/lib/tours";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Schedule home tours · My.REC.Homes", robots: { index: false, follow: false } };

/** Opened from the home tour email. Nothing is sent until the person taps the request button. */
export default async function ToursPage({ params, searchParams }: { params: { token: string }; searchParams: { back?: string } }) {
  const back = searchParams.back && searchParams.back.startsWith("/") && !searchParams.back.startsWith("//") ? searchParams.back : null;
  const fileId = verifyTour(params.token);
  const db = supabaseAdmin();
  const { data: f } = fileId
    ? await db.from("files").select("id, journey, status, search_link, profiles:owner_id (first_name)").eq("id", fileId).maybeSingle() : { data: null };
  if (!f || !isTourJourney((f as any).journey))
    return (
      <div className="stack">
        <h1>This link has expired</h1>
        <p className="lead">Sign in to see your file and schedule your tours.</p>
        <Link className="btn" href="/">Sign in</Link>
      </div>
    );
  if (f.status === "lost" || f.status === "won")
    return (
      <div className="stack">
        <h1>This file is closed</h1>
        <p className="lead">Message us from your file if plans change and we&apos;ll pick it back up.</p>
        <Link className="btn" href={`/file/${f.id}`}>Open my file</Link>
      </div>
    );
  const { data: blocks } = await db.from("tour_blocks").select("id, day, part, status").eq("file_id", f.id)
    .in("status", ["requested", "confirmed"]).gte("day", todayET()).order("day");
  const first = (f as any).profiles?.first_name;
  const rent = (f as any).journey === "rent";
  return (
    <div className="stack">
      <h1>{first && first !== "Friend" ? `${first}, let's tour ${rent ? "rentals" : "homes"}` : `Let's tour ${rent ? "rentals" : "homes"}`}</h1>
      <p className="lead">Pick the blocks of time that work for you over the next 14 days. We can see up to 10 {rent ? "rentals" : "homes"} in a single day, listed by any agent, so you see everything in one trip.</p>
      {(f as any).search_link && (
        <div className="card" style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <span><b>{rent ? "Rentals to tour" : "Homes to tour"}</b><br /><span className="muted small">Browse your live search and note the ones you want to see.</span></span>
          <a className="btn" href={(f as any).search_link} target="_blank" rel="noopener noreferrer">{rent ? "Rentals to tour" : "Homes to tour"} &rarr;</a>
        </div>
      )}
      <TourPicker token={params.token} days={tourDays().map((iso) => ({ iso, label: dayLabel(iso) }))} existing={(blocks ?? []) as any} back={back} />
      <p className="fine">Your time is held as a request. It depends on the homes being available to show and on your agent&apos;s calendar, and your agent will reach out to set the actual tour times. <Link href={`/file/${f.id}`}>Open my file</Link></p>
    </div>
  );
}
