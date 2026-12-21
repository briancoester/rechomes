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

  const st = i.stageIndex;
  const docs = { href: `${file}#documents`, label: "Add documents" };
  const msg = { href: `${file}#messages`, label: "Message my agent" };

  // Buy and rent: the tour button stays until the offer / application stage is over.
  if (i.tourable) {
    const noun = rentJ ? "rentals" : "homes";
    const label = i.upcomingBlock ? "Add another block" : "Schedule a tour block";
    const block = i.upcomingBlock ? `Your tour block is in: ${blockText(i.upcomingBlock.day, i.upcomingBlock.part as any)}. Your agent will reach out to set the actual tour times. ` : "";
    let text: string;
    if (st <= 1) text = `${block || ""}Next, schedule your tours. Block the days and times you're free to see ${noun}. We can tour up to 10 in a day, listed by any agent, and your agent will reach out to set the actual times.`;
    else if (st === 2) text = `${block}You're in the ${rentJ ? "rental" : "home"} search. Keep touring: schedule as many tour blocks as you like. ${rentJ ? "At the same time, pick the rentals you want to see and get your documents ready (ID, proof of income and references) so you can apply fast." : "At the same time, talk to a lender about pre-approval and sign your buyer agent agreement. Those take a few days to a few weeks and won't hold up your tours."}`;
    else text = rentJ
      ? `${block}You found a place you like. Your agent will help you submit a complete application package. Need to see more rentals first? You can still schedule tour blocks.`
      : `${block}You found a home you like. Your agent will help you write and negotiate your offer and go under contract. Want to see more homes first? You can still schedule tour blocks.`;
    return { text: text.trim(), href: i.tourUrl, label };
  }

  const J = i.journey;
  const sellish = J === "sell" || J === "listing";
  if (sellish) {
    const rep = J === "listing" ? "rent analysis" : "value report";
    if (st <= 1) return i.hasReport
      ? { text: `Your ${rep} is ready. Review it, then message your agent to set up your listing consultation, where you'll walk the ${J === "listing" ? "unit" : "home"} together and set the plan.`, href: `${file}#report`, label: "Review my report" }
      : { text: `Next, you'll receive your ${rep}. Your agent is preparing it from the details you gave us${J === "listing" ? "" : ", with as-is and as-repaired estimates"}. We'll email you the moment it's ready. Photos and documents you add now make it more accurate.`, href: docs.href, label: "Add photos & documents" };
    if (st === 2) return { text: J === "listing"
      ? "Next up is your listing agreement. Your agent will walk you through the terms and scope of service so you can get your unit on the market."
      : `Next up is your listing consultation. You and your agent will walk the home, go over your value report and agree on a price, timing and plan to sell. Message your agent to pick a time.`, ...msg };
    if (st === 3) return { text: J === "listing"
      ? "Your unit is being marketed. Your agent will handle photos, the listing and showings. Add any photos, floor plans or HOA and utility details you have."
      : "Time to get the home market-ready. Your agent will guide repairs, cleaning, staging and professional photos. Add repair quotes, receipts or photos here so everything stays in one place.", ...docs };
    if (st === 4) return { text: J === "listing"
      ? "Applications are coming in. Your agent screens and qualifies applicants and will bring you the best ones to choose from."
      : "Your home is live on the MLS and REC.Homes. Keep it show-ready and your agent will share showing feedback and updates here.", ...(J === "listing" ? msg : msg) };
    if (st === 5) return { text: J === "listing"
      ? "Your lease is being signed and the deposit collected. Your agent will confirm when it's fully executed."
      : "Offers are coming in. Your agent logs each one here with its price and terms so you can compare them side by side. Message your agent with questions before you decide.", href: J === "listing" ? msg.href : `${file}#offers`, label: J === "listing" ? msg.label : "See my offers" };
    if (st === 6) return { text: J === "listing"
      ? "Your tenant is moving in. Your agent will help with the move-in walkthrough."
      : "You're under contract. Over the next few weeks come the buyer's inspection, the appraisal and the buyer's loan approval. Respond quickly to any repair requests and upload anything your agent asks for.", ...docs };
    return { text: J === "listing" ? "Your unit is occupied. Your agent will stay in touch about renewals." : "Your sale is closed. Congratulations! Your closing documents are saved in your file.", href: null, label: null };
  }

  if (J === "buy" || J === "rent") {
    const rentJ2 = J === "rent";
    if (rentJ2 ? st === 4 : st === 4) return { text: rentJ2 ? "You're approved. Your agent will help you sign the lease and pay the deposit." : "You're under contract. Over the next few weeks come your inspection, the appraisal and loan approval. Respond quickly to requests and upload anything your agent or lender asks for.", ...docs };
    if (st === 5) return { text: rentJ2 ? "Move-in is here. Do the walkthrough, take photos of anything that needs fixing and collect your keys." : "Closing is near. You'll do a final walkthrough and then sign at settlement. Your agent will confirm the time and what to bring.", ...msg };
    return { text: rentJ2 ? "Welcome home! Your move-in is complete." : "The home is yours. Congratulations!", href: null, label: null };
  }

  if (J === "finance") {
    if (st <= 1) return { text: "Next, you'll be matched with a loan officer and introduced. They'll reach out to talk through your goal and starting point.", ...msg };
    if (st === 2) return { text: "Upload your ID, recent pay stubs and two months of bank statements so your loan officer can get started.", ...docs };
    if (st === 3) return { text: "Your loan officer is preparing your pre-approval letter. Keep your documents current and answer any questions that come up.", ...docs };
    if (st === 4) return { text: "Your loan officer will review down-payment assistance and loan program options with you. Message them with questions.", ...msg };
    if (st === 5) return { text: "Your loan is in process. Underwriting may ask for more documents. Responding the same day keeps things moving.", ...docs };
    return { text: "Your loan is funded. Congratulations!", href: null, label: null };
  }

  if (i.openTask) return { text: i.openTask, href: `${file}#tasks`, label: "See my to-do list" };
  return { text: "You're up to date. Your team will post here with the next move.", href: null, label: null };
}
