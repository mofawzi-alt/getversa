import { authorizePublishRequest } from "../_shared/publish-auth.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Daily Poll Batch Notify — sends ONE governed push per user per day at 7am Cairo
 * announcing the day's fresh polls. Replaces the per-poll blast trigger and the
 * 3-batch (morning/afternoon/evening) schedule.
 *
 * notification_type: "daily_poll_batch" (priority 3 — high enough to land but
 * still respects the 3/day cap, user prefs, and quiet hours).
 */
serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  { const denied = await authorizePublishRequest(req, corsHeaders); if (denied) return denied; }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Optional push for one timed release batch (off by default per Calendar row).
    const payload = await req.json().catch(() => ({}));
    if (payload?.timed === true) {
      return await sendTimedReleasePush(supabase, payload, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    }

    // Count fresh polls (last 24h) so the copy can be a little dynamic
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: freshCount } = await supabase
      .from("polls")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since)
      .eq("is_active", true);

    const polls = freshCount ?? 0;

    // Provocative, culturally-relevant morning push templates
    const morningCopy = [
      { title: "Egypt has spoken… but they're wrong 👀", body: "New debates just dropped. Go prove the majority wrong." },
      { title: "Be honest — you already have an opinion", body: `${polls} fresh polls waiting. Swipe your truth.` },
      { title: "The street is divided this morning", body: "Your vote could flip the results. Don't just watch." },
      { title: "☀️ Your morning dilemma is here", body: "One swipe. Define your day. Egypt's watching." },
      { title: "You're either with the 70% or the bold 30%", body: `${polls} new debate${polls === 1 ? '' : 's'}. Which side are you on?` },
      { title: "This one's going to start arguments 🔥", body: "New polls live. Get your opinion in before your friends do." },
    ];
    const pick = morningCopy[Math.floor(Math.random() * morningCopy.length)];
    const title = pick.title;
    const body = pick.body;

    console.log(`Daily poll batch notify — ${polls} fresh polls`);

    // Hard idempotency guard: if this job gets triggered multiple times in the same morning,
    // do not send the morning batch again to users who already received it recently.
    const dedupeSince = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
    const { data: recentSends, error: recentSendsError } = await supabase
      .from("notification_log")
      .select("user_id")
      .eq("notification_type", "daily_poll_batch")
      .gte("sent_at", dedupeSince);

    if (recentSendsError) throw recentSendsError;

    const alreadySentUserIds = new Set((recentSends ?? []).map((row) => row.user_id));

    // Fetch all users
    const { data: users, error: usersError } = await supabase.from("users").select("id");
    if (usersError) throw usersError;

    if (!users?.length) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, total_users: 0, skipped_already_sent: 0 }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const eligibleUsers = users.filter((u) => !alreadySentUserIds.has(u.id));

    if (!eligibleUsers.length) {
      return new Response(
        JSON.stringify({
          success: true,
          sent: 0,
          skipped: 0,
          skipped_already_sent: users.length,
          total_users: users.length,
          fresh_polls: polls,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // One governed notification per eligible user.
    const results = await Promise.allSettled(
      eligibleUsers.map((u) =>
        fetch(`${SUPABASE_URL}/functions/v1/send-governed-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          },
          body: JSON.stringify({
            user_id: u.id,
            notification_type: "daily_poll_batch",
            priority: 3,
            title,
            body,
            url: "/home",
            data: { fresh_count: polls },
          }),
        }).then((r) => r.json())
      )
    );

    const sent = results.filter(
      (r: any) => r.status === "fulfilled" && r.value?.sent
    ).length;
    const skipped = eligibleUsers.length - sent;
    const skippedAlreadySent = users.length - eligibleUsers.length;

    console.log(`Daily poll batch: ${sent} sent, ${skipped} skipped (cap/prefs/quiet), ${skippedAlreadySent} skipped (already sent recently)`);

    return new Response(
      JSON.stringify({ success: true, sent, skipped, skipped_already_sent: skippedAlreadySent, total_users: users.length, fresh_polls: polls }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error in batch-release-notify:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});

const TIMED_COPY = [
  { title: "New questions just dropped 👀", body: "Fresh debates are live. Add your voice before the results settle." },
  { title: "Fresh drop on Versa 🔥", body: "New questions are waiting. See where you stand." },
  { title: "Egypt is voting right now", body: "A new batch of questions just went live. Pick your side." },
  { title: "Your next debate is ready", body: "New questions just landed. One swipe each." },
];

/**
 * One push per timed release batch. The batch is claimed atomically on its Calendar
 * rows (release_notified_at), so retries or overlapping runs cannot send it twice.
 * Each user still passes the governed sender: preferences, quiet hours and the 3/day cap.
 */
async function sendTimedReleasePush(supabase: any, payload: any, url: string, serviceKey: string): Promise<Response> {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });
  const date = String(payload?.release_date ?? "");
  const time = String(payload?.release_time ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return json({ error: "invalid batch" }, 400);

  const { data: claimed, error: claimError } = await supabase
    .from("poll_calendar")
    .update({ release_notified_at: new Date().toISOString() })
    .eq("release_date", date)
    .eq("release_time", `${time}:00`)
    .eq("status", "published")
    .eq("notify_on_release", true)
    .is("release_notified_at", null)
    .select("id");
  if (claimError) throw claimError;
  if (!claimed?.length) return json({ success: true, sent: 0, skipped: "already notified or not opted in" });

  const users: { id: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("users").select("id").order("id").range(from, from + 999);
    if (error) throw error;
    users.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const copy = TIMED_COPY[(Number(time.slice(0, 2)) + Number(date.slice(-2))) % TIMED_COPY.length];
  const results = await Promise.allSettled(users.map((u) =>
    fetch(`${url}/functions/v1/send-governed-notification`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({
        user_id: u.id, notification_type: "daily_poll_batch", priority: 3,
        title: copy.title, body: copy.body, url: "/home",
        data: { batch_key: `${date}T${time}`, timed_release: true },
      }),
    }).then((r) => r.json())
  ));
  const sent = results.filter((r: any) => r.status === "fulfilled" && r.value?.sent).length;
  console.log(`Timed release push ${date} ${time}: ${sent} sent, ${users.length - sent} skipped (cap/prefs/quiet)`);
  return json({ success: true, sent, skipped: users.length - sent, total_users: users.length, batch: `${date}T${time}` });
}
