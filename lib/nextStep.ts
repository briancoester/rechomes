import { blockText } from "@/lib/tourText";

export type NextStepInput = {
  fileId: string; journey: string; status: string; snoozedUntil?: string | null;
  stageIndex: number; stepsLeft: number; tourable: boolean; tourUrl: string;
  upcomingBlock?: { day: string; part: string; status: string } | null;
  hasReport: boolean; docCount: number; openTask?: string | null;
};
export type NextStep = { text: string; href: string | null; label: string | null };

/** One plain sentence about what to do next, with a button when there is one. Shared by the portal and the file page. */
export function nextStepFor(i: NextStepInput): NextStep {
  const file = `/file/${i.fileId}`;
  const rentJ = i.journey === "rent";
  if (i.status === "dormant")
    return { text: `This file is paused${i.snoozedUntil ? ` until ${new Date(i.snoozedUntil).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}. Open it whenever you're ready to pick it back up.`, href: file, label: "Open my file" };
  if (i.stepsLeft > 0)
    return { text: `Finish your profile. ${i.stepsLeft} short screen${i.stepsLeft > 1 ? "s" : ""} left. The more your agent knows, the better the first call goes.`, href: `/start/${i.journey}?file=${i.fileId}`, label: "Continue" };
  if (i.tourable && !i.upcomingBlock)
    return { text: `Schedule your tours. Block time to see ${rentJ ? "rentals" : "homes"}. We can tour up to 10 in a day, listed by any agent, and your agent will reach out to set the actual times.`, href: i.tourUrl, label: "Schedule a tour block" };
  if (i.tourable && i.upcomingBlock)
    return { text: `Your tour block is in: ${blockText(i.upcomingBlock.day, i.upcomingBlock.part as any)}. Your agent will reach out to set the actual tours. Meanwhile, ${rentJ ? "pick the rentals you want to see and get your documents ready" : "pick the homes you want to see, sign your buyer agent agreement and talk to a lender about pre-approval"}.`, href: i.tourUrl, label: "Add another block" };
  if ((i.journey === "sell" || i.journey === "listing") && i.hasReport)
    return { text: `Review your ${i.journey === "listing" ? "rent analysis" : "value report"}. Then message your agent to pick a time for your listing consultation.`, href: `${file}#report`, label: "Review my report" };
  if ((i.journey === "sell" || i.journey === "listing") && !i.hasReport)
    return { text: `Your agent is preparing your ${i.journey === "listing" ? "rent analysis" : "value report"}. We'll email you when it's ready. Add photos and documents in the meantime.`, href: `${file}#documents`, label: "Add documents" };
  if (i.journey === "finance" && i.docCount === 0)
    return { text: "Upload your ID, recent pay stubs and two months of bank statements so your loan officer can get started.", href: `${file}#documents`, label: "Add documents" };
  if (!i.docCount)
    return { text: "Add your first document. Files move faster when paperwork is in before it's asked for.", href: `${file}#documents`, label: "Add a document" };
  if (i.openTask) return { text: i.openTask, href: `${file}#tasks`, label: "See my to-do list" };
  return { text: "You're up to date. Your team will post here with the next move.", href: null, label: null };
}
