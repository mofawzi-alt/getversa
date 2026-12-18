import { authorizePublishRequest } from "../_shared/publish-auth.ts";
// Morning run: publishes approved rows for today that have NO release_time.
// The hourly schedule (body {"mode":"morning_scheduled"}) fires it in the admin-set
// Cairo hour (daily_poll_settings.release_hour_cairo); body {} runs it immediately.
// Timed run (frequent schedule, body {"mode":"timed"}): publishes approved rows whose
// Cairo release_time has arrived. Silent unless a row opted in to a push.
// Every row is claimed atomically (approved -> published) before its poll is created,
// so retries and overlapping runs cannot publish or notify twice.
// 1) Publishes approved poll_calendar rows as real polls (is_active=true)
// 2) If zero approved rows for today → no-op (queue logic naturally pulls random unvoted polls)
// 3) Sends admin notifications + triggers the daily batch push
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { batchKey, cairoNow, collectionLinkRow, isDue, normalizeReleaseTime, shiftDate, type ReleaseMode } from "../_shared/calendar-release.ts";

/* ── Auto-hook subtitle generator ── */
const HOOK_POOLS: Record<string, string[]> = {
  food: ["Be honest…", "Your taste says everything.", "This exposes your vibe.", "No neutral answers here.", "People will judge this choice.", "This is personal.", "Pick your comfort zone."],
  lifestyle: ["Be honest…", "This says a lot about you.", "Your choice defines your vibe.", "No middle ground here.", "Pick your side.", "Your answer might be unpopular."],
  celebrities: ["Nobody's neutral on this.", "This will start arguments.", "The internet can't agree.", "Pick carefully — people are watching.", "This one divides Egypt."],
  media: ["The ultimate struggle.", "Stop arguing — just vote.", "No one agrees on this.", "This is more controversial than it looks.", "Choose wisely."],
  brands: ["This exposes your taste.", "Loyalty check.", "Your wallet already voted.", "Brand wars — pick your side.", "This choice is personal."],
  social: ["Egypt is divided on this.", "Which side of history are you on?", "No one agrees on this.", "Your answer might be unpopular.", "Don't sit this one out."],
  daily: ["Quick — don't overthink it.", "Your morning dilemma.", "Choose.", "Pick your mission.", "A or B?", "Be honest…"],
  _default: ["Be honest…", "Pick your side.", "No neutral answers here.", "This says a lot about you.", "Your answer might be unpopular.", "Are you with the majority?"],
};
function generateHook(category: string): string {
  const cat = (category || '').toLowerCase();
  let pool: string[];
  if (cat.includes('food') || cat.includes('dining')) pool = HOOK_POOLS.food;
  else if (cat.includes('lifestyle') || cat.includes('fashion')) pool = HOOK_POOLS.lifestyle;
  else if (cat.includes('celeb') || cat.includes('entertainment')) pool = HOOK_POOLS.celebrities;
  else if (cat.includes('media') || cat.includes('streaming')) pool = HOOK_POOLS.media;
  else if (cat.includes('brand') || cat.includes('tech') || cat.includes('product')) pool = HOOK_POOLS.brands;
  else if (cat.includes('social') || cat.includes('opinion') || cat.includes('culture')) pool = HOOK_POOLS.social;
  else if (cat.includes('daily') || cat.includes('morning')) pool = HOOK_POOLS.daily;
  else pool = HOOK_POOLS._default;
  return pool[Math.floor(Math.random() * pool.length)];
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function cairoToday(): string {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" });
  return fmt.format(new Date()); // YYYY-MM-DD
}

async function notifyAdmins(supabase: any, title: string, body: string, data: Record<string, any> = {}) {
  const { data: admins } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (!admins?.length) return;
  const rows = admins.map((a: any) => ({
    user_id: a.user_id, title, body, type: "admin_calendar", data,
  }));
  await supabase.from("notifications").insert(rows);
}

// Fill in a missing Egyptian Arabic version for a calendar row via the AI gateway.
async function translateToArabic(row: any): Promise<{ question_ar: string; option_a_ar: string; option_b_ar: string; subtitle_ar: string | null } | null> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return null;
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              'Translate this poll into natural spoken Egyptian Arabic (not formal fusha). Keep brand and celebrity names as-is. Keep the same tone and energy. Reply with VALID JSON only: {"question_ar": "...", "option_a_ar": "...", "option_b_ar": "...", "subtitle_ar": "..."} where subtitle_ar is a short catchy Egyptian Arabic hook like "بجدارة؟ اختار".',
          },
          {
            role: "user",
            content: JSON.stringify({ question: row.question, option_a: row.option_a, option_b: row.option_b, subtitle: row.subtitle || "" }),
          },
        ],
        temperature: 0.3,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "";
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    if (!parsed.question_ar || !parsed.option_a_ar || !parsed.option_b_ar) return null;
    return {
      question_ar: String(parsed.question_ar).trim(),
      option_a_ar: String(parsed.option_a_ar).trim(),
      option_b_ar: String(parsed.option_b_ar).trim(),
      subtitle_ar: parsed.subtitle_ar ? String(parsed.subtitle_ar).trim() : null,
    };
  } catch (e) {
    console.error("translateToArabic failed", e);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  { const denied = await authorizePublishRequest(req, corsHeaders); if (denied) return denied; }

  try {
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const now = cairoNow();
    let dates: string[] = [now.date];
    let mode: ReleaseMode = "morning";
    try {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        if (body?.mode === "timed") mode = "timed";
        else if (body?.mode === "morning_scheduled") {
          // Hourly schedule: the morning release runs only in the admin-set Cairo hour,
          // so it follows Cairo local time all year (including daylight saving).
          const { data: settings } = await supabase.from("daily_poll_settings").select("release_hour_cairo").limit(1).maybeSingle();
          const releaseHour = (settings as any)?.release_hour_cairo ?? 7;
          if (now.hour !== releaseHour) {
            return new Response(JSON.stringify({ ok: true, skipped: "not the morning release hour", hour: now.hour, release_hour: releaseHour }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
        else if (Array.isArray(body?.dates) && body.dates.length) dates = body.dates;
        else if (typeof body?.date === "string") dates = [body.date];
      }
    } catch (_) {}

    let request = supabase.from("poll_calendar").select("*").eq("status", "approved");
    request = mode === "timed"
      ? request.in("release_date", [now.date, shiftDate(now.date, -1)]).not("release_time", "is", null)
      : request.in("release_date", dates).is("release_time", null);
    const { data: candidates, error } = await request;
    if (error) throw error;
    const approved = (candidates || []).filter((row: any) => isDue(row, now, mode, dates));
    const today = dates.join(",");
    const notifyBatches = new Map<string, { release_date: string; release_time: string }>();

    let publishedCount = 0;
    let linkFailures = 0;

    if (approved && approved.length > 0) {
      for (const row of approved) {
        // Atomic claim: only one run can move a row from approved to published.
        const { data: claimed, error: claimErr } = await supabase
          .from("poll_calendar")
          .update({ status: "published", published_at: new Date().toISOString() })
          .eq("id", row.id)
          .eq("status", "approved")
          .select("id");
        if (claimErr || !claimed?.length) continue;

        // Auto-generate hook subtitle if not manually set
        const subtitle = row.subtitle || generateHook(row.category || '');

        // Arabic version: keep admin-provided wording, otherwise auto-translate
        let ar = {
          question_ar: row.question_ar || null,
          option_a_ar: row.option_a_ar || null,
          option_b_ar: row.option_b_ar || null,
          subtitle_ar: row.subtitle_ar || null,
        };
        if (!ar.question_ar || !ar.option_a_ar || !ar.option_b_ar) {
          const translated = await translateToArabic(row);
          if (translated) {
            ar = {
              question_ar: ar.question_ar || translated.question_ar,
              option_a_ar: ar.option_a_ar || translated.option_a_ar,
              option_b_ar: ar.option_b_ar || translated.option_b_ar,
              subtitle_ar: ar.subtitle_ar || translated.subtitle_ar,
            };
            // Persist back to the calendar row so it is reviewable
            await supabase
              .from("poll_calendar")
              .update(ar)
              .eq("id", row.id);
          }
        }

        const { data: poll, error: pErr } = await supabase
          .from("polls")
          .insert({
            question: row.question,
            option_a: row.option_a,
            option_b: row.option_b,
            question_ar: ar.question_ar,
            option_a_ar: ar.option_a_ar,
            option_b_ar: ar.option_b_ar,
            subtitle_ar: ar.subtitle_ar,
            image_a_url: row.image_a_url || null,
            image_b_url: row.image_b_url || null,
            category: row.category || null,
            target_country: row.target_country || null,
            target_age_range: row.target_age_range || null,
            target_gender: row.target_gender || null,
            is_active: true,
            poll_type: "core_index",
            expiry_type: "evergreen",
            created_by: row.created_by,
            starts_at: new Date().toISOString(),
            subtitle,
          })
          .select("id")
          .single();
        if (pErr) {
          console.error("Failed to publish row", row.id, pErr);
          // Release the claim so a later run can retry; nothing was published.
          await supabase
            .from("poll_calendar")
            .update({ status: "approved", published_at: null })
            .eq("id", row.id)
            .is("published_poll_id", null);
          continue;
        }
        await supabase
          .from("poll_calendar")
          .update({ published_poll_id: poll.id })
          .eq("id", row.id);
        publishedCount++;
        // Optional editorial collection: link the new question (never ownership). A failed
        // link is reported but never undoes the publication.
        if (row.collection_id) {
          const { data: collection } = await supabase.from("poll_campaigns").select("id, is_editorial").eq("id", row.collection_id).maybeSingle();
          const link = collectionLinkRow(row, poll.id, collection);
          if (link) {
            const { error: linkErr } = await supabase.from("campaign_polls").upsert(link, { onConflict: "campaign_id,poll_id", ignoreDuplicates: true });
            if (linkErr) { console.error("Failed to link row to collection", row.id, linkErr); linkFailures++; }
          } else linkFailures++;
        }
        if (mode === "timed" && row.notify_on_release === true) {
          notifyBatches.set(batchKey(row), { release_date: row.release_date, release_time: normalizeReleaseTime(row.release_time)! });
        }
      }

      if (publishedCount > 0 || mode === "morning") await notifyAdmins(
        supabase,
        `📅 ${publishedCount} polls published`,
        mode === "timed" ? `Timed release is live (${now.date} ${now.time} Cairo)` : `Today's calendar batch is live (${today})`,
        { date: mode === "timed" ? now.date : today, count: publishedCount, url: "/admin?tab=calendar" }
      );
    } else if (mode === "morning") {
      // Empty day → recycle naturally via daily queue (random unvoted)
      await notifyAdmins(
        supabase,
        "♻️ No approved polls today",
        `No calendar entries for ${today} — queue will recycle older unvoted polls per user.`,
        { date: today, url: "/admin?tab=calendar" }
      );
    }

    if (mode === "morning") {
      // Trigger morning batch push to all users (unchanged)
      try {
        await fetch(`${SUPABASE_URL}/functions/v1/batch-release-notify`, {
          method: "POST",
          headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
      } catch (e) { console.error("batch-release-notify failed", e); }
    } else {
      // Timed releases are silent unless a row opted in: one push per release batch.
      for (const batch of notifyBatches.values()) {
        try {
          await fetch(`${SUPABASE_URL}/functions/v1/batch-release-notify`, {
            method: "POST",
            headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({ timed: true, ...batch }),
          });
        } catch (e) { console.error("timed batch-release-notify failed", e); }
      }
    }

    return new Response(JSON.stringify({ ok: true, mode, published: publishedCount, link_failures: linkFailures, date: mode === "timed" ? now.date : today }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("release-daily-calendar error", e);
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
