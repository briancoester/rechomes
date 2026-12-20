import { notFound, redirect } from "next/navigation";
import IntakeForm from "@/components/IntakeForm";
import { isJourney } from "@/lib/framework";
import { parseGoals } from "@/lib/icons";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Start({
  params, searchParams,
}: { params: { journey: string }; searchParams: { file?: string; q?: string } }) {
  if (!isJourney(params.journey)) notFound();
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const queue = parseGoals(searchParams.q).filter((g) => g !== params.journey);

  // Resuming: pick up at the first screen they haven't completed.
  if (searchParams.file) {
    const { data: file } = await supabase
      .from("files").select("id, journey, data, steps_done").eq("id", searchParams.file).single();
    if (file) {
      return (
        <IntakeForm
          journeyKey={file.journey}
          fileId={file.id}
          initialData={file.data ?? {}}
          startStep={file.steps_done}
          queue={queue}
        />
      );
    }
  }
  return <IntakeForm journeyKey={params.journey} queue={queue} />;
}
