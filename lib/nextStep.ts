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

  // Every message answers one question: what do I do now to reach the next milestone?
  // Buy and rent: the tour button stays until the offer / application stage is over.
  if (i.tourable) {
    const label = i.upcomingBlock ? "Add another block" : "Schedule a tour block";
    const block = i.upcomingBlock ? `Your tour block is booked for ${blockText(i.upcomingBlock.day, i.upcomingBlock.part as any)}, and your agent will call to lock in exact times. ` : "";
    let text: string;
    if (rentJ) {
      if (st <= 1) text = "Your next step: pick the days you're free to see rentals. Block a morning, afternoon or evening, and we can tour up to 10 places in a day, listed by any agent. Your agent will call to set the exact times.";
      else if (st === 2) text = `${block}Your next step: find the one. Tour as many rentals as you like (add a block any time), and get your proof of income and references ready so you can apply the same day you fall in love with a place.`;
      else text = `${block}Your next step: submit your application. Your agent will help you assemble a complete package so it's ready to approve. Still looking? You can add more tour blocks.`;
    } else {
      if (st <= 1) text = "Your next step: pick the days you're free to see homes. Block a morning, afternoon or evening, and we can tour up to 10 homes in a day, listed by any agent. Your agent will call to set the exact times.";
      else if (st === 2) text = `${block}Your next step: find the home you love and make an offer. Keep touring (add a block any time), and while you do, talk to a lender about pre-approval and sign your buyer agent agreement. Both take a few days and won't slow your tours.`;
      else text = `${block}Your next step: get under contract. Your agent will help you write a strong offer and negotiate the terms. Still want to see more homes? You can add tour blocks.`;
    }
    return { text: text.trim(), href: i.tourUrl, label };
  }

  const J = i.journey;
  const sellish = J === "sell" || J === "listing";
  if (sellish) {
    const rep = J === "listing" ? "comparable rental analysis" : "value report";
    if (st <= 1) return i.hasReport
      ? { text: `Your next step: review your ${rep}, then message your agent to book your listing ${J === "listing" ? "agreement review" : "consultation"}. ${J === "listing" ? "You'll see what your unit should rent for." : "You'll see what your property is worth as-is and as-repaired."}`, href: `${file}#report`, label: "Review my report" }
      : { text: `Your next step: receive your ${rep}. Your agent is preparing it right now${J === "listing" ? ", showing what your unit should rent for each month, with comparable rentals nearby" : ", with what your property is worth as-is and as-repaired"}. We'll email you the moment it's ready. Photos and documents you add now make it sharper.`, href: docs.href, label: "Add photos & documents" };
    if (st === 2) return { text: J === "listing"
      ? "Your next step: sign your listing agreement. Your agent will walk you through the terms and exactly what we'll do for you, so your unit hits the market with a plan."
      : "Your next step: your listing consultation. You and your agent will walk the property, review your value report and set your price, timing and plan to sell. Message your agent to pick a time.", ...msg };
    if (st === 3) return { text: J === "listing"
      ? "Your next step: get your unit ready to shine. Your agent handles photos, the listing and showings. Add any floor plans, HOA and utility details you have."
      : "Your next step: get the property ready to sell. Your agent will guide the repairs, cleaning, staging and photos that bring in stronger offers. Add quotes, receipts and photos here so it all stays in one place.", ...docs };
    if (st === 4) return { text: J === "listing"
      ? "Your next step: choose your tenant. Your agent is screening applicants and will bring you the strongest ones to pick from."
      : "Your next step: offers. Your property is live on the MLS and REC.Homes. Keep it show-ready, and your agent will share showing feedback and updates right here.", ...msg };
    if (st === 5) return { text: J === "listing"
      ? "Your next step: sign the lease. Your agent will confirm when it's fully signed and the deposit is collected."
      : "Your next step: choose your offer. Your agent logs every offer here with its price and terms so you can compare them side by side. Message your agent with any questions before you decide.", href: J === "listing" ? msg.href : `${file}#offers`, label: J === "listing" ? msg.label : "See my offers" };
    if (st === 6) return { text: J === "listing"
      ? "Your next step: your tenant moves in. Your agent will help with the move-in walkthrough."
      : "Your next step: close. Your buyer's inspection, appraisal and loan approval happen over the next few weeks. Answer repair requests quickly and upload anything your agent asks for, and you'll hand over the keys.", ...docs };
    return { text: J === "listing" ? "Your unit is occupied. Your agent will stay in touch about renewals." : "Your property is sold. Congratulations! Your closing documents are saved in your file.", href: null, label: null };
  }

  if (J === "buy" || J === "rent") {
    const r = J === "rent";
    if (st === 4) return { text: r
      ? "Your next step: move in. Sign your lease, pay your deposit and your agent will set up your keys and walkthrough."
      : "Your next step: close and get your keys. Your inspection, appraisal and loan approval happen over the next few weeks. Answer requests quickly and upload anything your agent or lender asks for, and the home is yours.", ...docs };
    if (st === 5) return { text: r
      ? "Your next step: collect your keys. Do your walkthrough, photograph anything that needs fixing and enjoy your new place."
      : "Your next step: settlement. You'll do a final walkthrough and sign your closing papers. Your agent will confirm the time and what to bring, and then the home is yours.", ...msg };
    return { text: r ? "Welcome home! Your move-in is complete." : "The home is yours. Congratulations!", href: null, label: null };
  }

  if (J === "finance") {
    if (st <= 1) return { text: "Your next step: meet your loan officer. We'll match and introduce you, and they'll call to talk through your goal and your starting point.", ...msg };
    if (st === 2) return { text: "Your next step: send your documents. Upload your recent pay stubs and two months of bank statements so your loan officer can get you pre-approved.", ...docs };
    if (st === 3) return { text: "Your next step: your pre-approval letter. Your loan officer is putting it together. Keep your documents current and answer any questions that come up.", ...docs };
    if (st === 4) return { text: "Your next step: choose your program. Your loan officer will review down-payment assistance and loan options with you. Message them with questions.", ...msg };
    if (st === 5) return { text: "Your next step: loan funded. Underwriting may ask for more documents, and a same-day reply keeps you on schedule.", ...docs };
    return { text: "Your loan is funded. Congratulations!", href: null, label: null };
  }

  if (i.openTask) return { text: i.openTask, href: `${file}#tasks`, label: "See my to-do list" };
  return { text: "You're up to date. Your team will post here with the next move.", href: null, label: null };
}
