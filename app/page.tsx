import { redirect } from "next/navigation";
import SignIn from "@/components/SignIn";
import { getMe, landingFor } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const me = await getMe();
  if (me) redirect(searchParams.next && searchParams.next.startsWith("/") ? searchParams.next : landingFor(me.role));
  return <SignIn next={searchParams.next} />;
}
