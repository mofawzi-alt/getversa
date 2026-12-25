// Tags one question on the five decision dimensions with the owner-approved rules.
// Called by the database when a question is created or reworded (one queued row per question),
// or by the scheduler, the service role or a signed-in admin with { poll_id }.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { streamResponse } from "npm:@lovable.dev/ai-gateway@0.4.1";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { authorizeNotifyRequest } from "../_shared/notify-auth.ts";
import { parseProposals, TAGGING_RULES, TAGGING_SCHEMA, taggingInput } from "../_shared/dimension-tagging.ts";

const Body = z.object({ poll_id: z.string().uuid() });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const auth = await authorizeNotifyRequest(req, "tag-question-dimensions", corsHeaders);
  if ("denied" in auth) return auth.denied;
  const parsed = Body.safeParse(auth.payload);
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: poll } = await db.from("polls")
    .select("id, question, option_a, option_b, category").eq("id", parsed.data.poll_id).maybeSingle();
  if (!poll) return json({ error: "Question not found" }, 404);

  try {
    const events = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: TAGGING_RULES,
      input: [{ role: "user", content: taggingInput([poll]) }],
      reasoning: { effort: "low" },
      text: { format: { type: "json_schema", name: "question_tags", schema: TAGGING_SCHEMA, strict: true } },
    });
    let text = "";
    let completed = false;
    for await (const event of events) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
    }
    if (!completed) return json({ error: "Tagging did not finish" }, 502);

    // No answer for this question means "leave it as it is", never "remove its tags".
    const tags = parseProposals(text, [poll.id]).get(poll.id);
    if (!tags) return json({ error: "No usable answer" }, 502);
    const { data: saved, error } = await db.rpc("apply_question_tags", { p_poll_id: poll.id, p_tags: tags });
    if (error) return json({ error: error.message }, 500);
    return json({ poll_id: poll.id, tags: saved });
  } catch (error) {
    console.error("tagging failed", error);
    return json({ error: "Tagging failed" }, 502);
  }
});
