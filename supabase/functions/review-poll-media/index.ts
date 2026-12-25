import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { generateImage, querySystemOne } from "npm:@lovable.dev/ai-gateway@0.4.1";
import type {} from "../_shared/ai-gateway/models.d.ts";
import { authorizeNotifyRequest } from "../_shared/notify-auth.ts";
import { compressToJpeg } from "../_shared/compressImage.ts";
import { evaluateQualityAnswers, qualityRepairPrompt, qualityReviewQuestions, type QualityIssue, type QualityPoll } from "../_shared/poll-media-quality.ts";

const Body = z.object({
  poll_id: z.string().uuid().optional(),
  poll_ids: z.array(z.string().uuid()).min(1).max(10).optional(),
  action: z.enum(["check", "repair"]).default("check"),
  activate: z.boolean().optional(),
  source: z.string().max(40).optional(),
}).refine((body) => body.poll_id || body.poll_ids, { message: "poll_id or poll_ids is required" });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

type PollRow = QualityPoll & {
  image_a_url: string | null;
  image_b_url: string | null;
  video_url: string | null;
  video_poster_url: string | null;
  video_a_url: string | null;
  video_b_url: string | null;
  is_active: boolean | null;
};

const mediaSnapshot = (poll: PollRow) => ({
  a: poll.image_a_url || poll.video_poster_url || null,
  b: poll.image_b_url || poll.video_poster_url || null,
  video_a: poll.video_a_url || null,
  video_b: poll.video_b_url || null,
  video: poll.video_url || null,
});

async function imageBlock(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  const length = Number(response.headers.get("content-length") || 0);
  if (length > 12 * 1024 * 1024) throw new Error("Image is too large to review");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error("Image is empty");
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const mime = (response.headers.get("content-type") || "image/jpeg").split(";")[0];
  return { type: "image" as const, mime_type: mime === "image/jpg" ? "image/jpeg" : mime, data: btoa(binary) };
}

async function checkPoll(poll: PollRow) {
  const media = mediaSnapshot(poll);
  if (!media.a || !media.b) {
    return { status: "flagged" as const, issues: [{ code: "missing_media", side: "pair" as const, reason: "A still image is missing for one or both options.", probability: 0, severity: "fail" as const }], media, usage: null };
  }
  const [a, b] = await Promise.all([imageBlock(media.a), imageBlock(media.b)]);
  const result = await querySystemOne({
    model: "google/gemini-decision-2",
    input: [
      { type: "text", text: `Question: ${poll.question}\nOption A: ${poll.option_a}\nOption B: ${poll.option_b}\nImage A is the first image; image B is the second image. Judge the pair, not whether you personally like either option.` },
      a, b,
    ],
    questions: qualityReviewQuestions(poll),
  });
  const evaluated = evaluateQualityAnswers(poll, result.answers);
  return { ...evaluated, media, usage: result.usage };
}

async function generateReplacement(db: any, poll: PollRow, side: "A" | "B") {
  const generated = await generateImage({
    model: "openai/gpt-image-2.5-sunburst",
    prompt: qualityRepairPrompt(poll, side),
    size: "1024x1536",
    quality: "high",
    output_format: "jpeg",
  });
  const encoded = generated.data?.[0]?.b64_json;
  if (!encoded) throw new Error("Image generation returned no image");
  const binary = atob(encoded);
  const raw = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) raw[i] = binary.charCodeAt(i);
  const jpeg = await compressToJpeg(raw);
  const bytes = jpeg || raw;
  const path = `quality/${poll.id}/${Date.now()}-${side.toLowerCase()}.jpg`;
  const { error } = await db.storage.from("poll-images").upload(path, bytes, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return { url: db.storage.from("poll-images").getPublicUrl(path).data.publicUrl as string, side };
}

async function saveReview(db: any, pollId: string, values: Record<string, unknown>) {
  const { error } = await db.from("poll_media_quality").upsert({ poll_id: pollId, updated_at: new Date().toISOString(), ...values }, { onConflict: "poll_id" });
  if (error) throw new Error(error.message);
}

async function reviewOne(db: any, poll: PollRow, action: "check" | "repair", activate: boolean, source: string) {
  const before = await checkPoll(poll);
  const now = new Date().toISOString();
  const base = {
    source,
    issues: before.issues,
    before_media: before.media,
    activate_on_pass: activate,
    checked_at: now,
    last_error: null,
    ...(before.status === "flagged" ? { flagged_at: now } : {}),
  };

  if (action === "check" || before.status !== "flagged") {
    // Borderline media needs human review; only a clean pass can activate a new question.
    if (activate && before.status === "passed" && poll.is_active === false) {
      await db.from("polls").update({ is_active: true }).eq("id", poll.id);
    }
    await saveReview(db, poll.id, { ...base, status: before.status });
    return { poll_id: poll.id, question: poll.question, status: before.status, issues: before.issues, media: before.media, usage: before.usage };
  }

  if (before.issues.some((issue: QualityIssue) => issue.code === "no_public_figure")) {
    await saveReview(db, poll.id, { ...base, status: "held", last_error: "Possible real public figure: an authentic licensed photo is required; AI replacement is not allowed." });
    await db.from("polls").update({ is_active: false }).eq("id", poll.id);
    return { poll_id: poll.id, question: poll.question, status: "held", issues: before.issues, media: before.media, usage: before.usage };
  }

  if (poll.video_url || poll.video_a_url || poll.video_b_url) {
    await saveReview(db, poll.id, { ...base, status: "held", last_error: "A failed video still needs a human-reviewed replacement video." });
    await db.from("polls").update({ is_active: false }).eq("id", poll.id);
    return { poll_id: poll.id, question: poll.question, status: "held", issues: before.issues, media: before.media, usage: before.usage };
  }

  const failed = before.issues.filter((issue: QualityIssue) => issue.severity === "fail");
  const sides = new Set<"A" | "B">();
  for (const issue of failed) {
    if (issue.side === "A" || issue.side === "B") sides.add(issue.side);
    else { sides.add("A"); sides.add("B"); }
  }
  const replacements = await Promise.all([...sides].map((side) => generateReplacement(db, poll, side)));
  const patch: Record<string, string> = {};
  for (const replacement of replacements) patch[`image_${replacement.side.toLowerCase()}_url`] = replacement.url;
  const { error: updateError } = await db.rpc("apply_media_quality_images", {
    p_poll_id: poll.id,
    p_image_a_url: patch.image_a_url || null,
    p_image_b_url: patch.image_b_url || null,
  });
  if (updateError) throw new Error(updateError.message);
  const changed = { ...poll, ...patch };
  const after = await checkPoll(changed);
  const fixed = after.status === "passed";
  const status = fixed ? "fixed" : after.status === "borderline" ? "borderline" : "held";
  await saveReview(db, poll.id, {
    ...base,
    status,
    after_issues: after.issues,
    after_media: after.media,
    attempts: 1,
    fixed_at: fixed ? new Date().toISOString() : null,
  });
  // Existing borderline questions stay visible for owner review; new ones stay held.
  if (after.status === "flagged" || activate) await db.from("polls").update({ is_active: fixed }).eq("id", poll.id);
  return { poll_id: poll.id, question: poll.question, status, issues: before.issues, after_issues: after.issues, media: before.media, after_media: after.media, usage: { before: before.usage, after: after.usage } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const auth = await authorizeNotifyRequest(req, "review-poll-media", corsHeaders);
  if ("denied" in auth) return auth.denied;
  const parsed = Body.safeParse({ action: "check", ...auth.payload });
  if (!parsed.success) return json({ error: parsed.error.flatten() }, 400);
  const ids = parsed.data.poll_ids || [parsed.data.poll_id!];
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: polls, error } = await db.from("polls")
    .select("id,question,option_a,option_b,category,target_country,target_countries,tags,image_a_url,image_b_url,video_url,video_poster_url,video_a_url,video_b_url,is_active")
    .in("id", ids);
  if (error) return json({ error: error.message }, 500);
  const byId = new Map((polls || []).map((poll: PollRow) => [poll.id, poll]));
  const results = [];
  for (const id of ids) {
    const poll = byId.get(id);
    if (!poll) { results.push({ poll_id: id, status: "error", error: "Question not found" }); continue; }
    try {
      results.push(await reviewOne(db, poll, parsed.data.action, Boolean(parsed.data.activate), parsed.data.source || "manual"));
    } catch (error) {
      console.error("media review failed", id, error);
      await saveReview(db, id, { status: "held", last_error: String(error), checked_at: new Date().toISOString() }).catch(() => {});
      results.push({ poll_id: id, question: poll.question, status: "error", error: String(error) });
    }
  }
  return json({ results });
});
