import { redirect } from "next/navigation";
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
    </>
  );
}
