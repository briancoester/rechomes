import type { Metadata } from "next";
import { verifyUnsub } from "@/lib/dripToken";
import UnsubscribeButton from "@/components/UnsubscribeButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Email preferences · My.REC.Homes", robots: { index: false, follow: false } };

export default function UnsubscribePage({ params }: { params: { token: string } }) {
  const ok = !!verifyUnsub(params.token);
  return (
    <div className="stack">
      <h1>Email preferences</h1>
      {ok ? (
        <>
          <p className="lead">Stop the home tips and education emails? You'll still get messages about your file, appointments and documents.</p>
          <div className="card"><UnsubscribeButton token={params.token} /></div>
        </>
      ) : <p className="lead">This link has expired. Sign in and message your team, and we'll take care of it.</p>}
    </div>
  );
}
