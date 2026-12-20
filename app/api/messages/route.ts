import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { journey, money } from "@/lib/framework";

const PROMPT_VERSION = "assistant@1.0.0";
const MODEL = "claude-sonnet-4-5";

/** The assistant's rules live in framework/agents/assistant.md, not in this file. */
async function assistantRules() {
  return readFile(path.join(process.cwd(), "framework/agents/assistant.md"), "utf8");
}

export async function POST(req: Request) {
  const supabase = supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { fileId, body } = await req.json();
  if (!body?.trim()) return NextResponse.json({ error: "Empty message" }, { status: 400 });

  // RLS confirms this user may write to this file.
  const { error: insErr } = await supabase
    .from("messages").insert({ file_id: fileId, author_id: user.id, author_kind: "client", body });
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 403 });
  await logEvent({ fileId, profileId: user.id, actor: "client", type: "message.sent" });
  await notify("client_message", fileId, { body });

  const { data: file } = await supabase
    .from("files").select("file_number, journey, stage_index, data").eq("id", fileId).single();
  const { data: report } = await supabase
    .from("reports").select("low_value, high_value, delivered_at")
    .eq("file_id", fileId).not("delivered_at", "is", null)
    .order("delivered_at", { ascending: false }).limit(1).maybeSingle();
  const { data: history } = await supabase
    .from("messages").select("author_kind, body").eq("file_id", fileId)
    .order("created_at", { ascending: false }).limit(8);

  if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
  const J = journey(file.journey);

  const context = [
    await assistantRules(),
    "",
    `File ${file.file_number} — ${J.label}. Current stage: ${J.stages[Math.min(file.stage_index, J.stages.length - 1)][0]}.`,
    `File details: ${JSON.stringify(file.data).slice(0, 3000)}`,
    report
      ? `Their agent's report: ${money(report.low_value)} / ${money(report.high_value)}.`
      : "Their report is still being prepared.",
  ].join("\n");

  const turns = (history ?? []).reverse().map((m) => ({
    role: (m.author_kind === "client" ? "user" : "assistant") as "user" | "assistant",
    content: m.body,
  }));
  if (turns.at(-1)?.role !== "user") turns.push({ role: "user", content: body });

  let reply: string;
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const res = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 400,
      system: context,
      messages: turns,
    });
    reply = res.content.filter((c) => c.type === "text").map((c: any) => c.text).join("").trim();
  } catch (e) {
    console.error("assistant failed", e);
    await supabaseAdmin().from("messages").insert({
      file_id: fileId, author_kind: "system",
      body: "Got your message — your agent will follow up shortly.",
    });
    return NextResponse.json({ ok: true });
  }

  // Written with the service role: an AI message is a system write, not a client one.
  await supabaseAdmin().from("messages").insert({
    file_id: fileId, author_kind: "ai", body: reply,
    ai_model: MODEL, ai_prompt_version: PROMPT_VERSION,
  });
  await logEvent({ fileId, actor: "ai", type: "ai.action_taken",
    payload: { kind: "assistant_reply", model: MODEL, prompt_version: PROMPT_VERSION } });

  return NextResponse.json({ ok: true, reply });
}
