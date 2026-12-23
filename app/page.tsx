import { redirect } from "next/navigation";
import Link from "next/link";
import SignIn from "@/components/SignIn";
import { getMe, landingFor } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: { next?: string; error?: string; start?: string } }) {
  const me = await getMe();
  if (me) redirect(searchParams.next && searchParams.next.startsWith("/") && !searchParams.next.startsWith("//") ? searchParams.next : landingFor(me.role));
  return (
    <>
      {searchParams.error === "auth" && (
        <p className="err" role="alert">That sign-in link didn&apos;t work or has expired. Enter your email to get a fresh code.</p>
      )}
      <SignIn next={searchParams.next} start={searchParams.start} />
      <section className="card calc-cta" aria-labelledby="free-tools" style={{ marginTop: 18 }}>
        <h2 id="free-tools" style={{ margin: 0 }}>Free calculators. No sign-in needed.</h2>
        <p className="muted" style={{ margin: 0 }}>See what you would net when you sell, or the cash you need to buy, in Maryland, DC and Virginia.</p>
        <div className="actions">
          <Link className="btn" href="/calculators/seller" style={{ width: "auto" }}>Seller net sheet</Link>
          <Link className="btn ghost" href="/calculators/buyer" style={{ width: "auto" }}>Buyer acquisition sheet</Link>
        </div>
      </section>
    </>
  );
}
