import { authorizePublishRequest } from "../_shared/publish-auth.ts";
// Runs hourly. Sends warning notifications to admins:
//  - 1 hr before release: today's batch has unapproved/draft rows
//  - 8 PM Cairo: tomorrow has zero approved rows
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { nextHourWindow } from "../_shared/calendar-release.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function cairoNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const m: Record<string, string> = {};
  for (const p of parts) m[p.type] = p.value;
  return { date: `${m.year}-${m.month}-${m.day}`, hour: parseInt(m.hour, 10) };
}

async function notifyAdmins(supabase: any, title: string, body: string, data: Record<string, any> = {}) {
  const { data: admins } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (!admins?.length) return;
  const rows = admins.map((a: any) => ({ user_id: a.user_id, title, body, type: "admin_calendar", data }));
  await supabase.from("notifications").insert(rows);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  { const denied = await authorizePublishRequest(req, corsHeaders); if (denied) return denied; }
  try {
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { date: today, hour } = cairoNow();

    const { data: settings } = await supabase.from("daily_poll_settings").select("release_hour_cairo").maybeSingle();
    const releaseHour = (settings as any)?.release_hour_cairo ?? 7;

    const fired: string[] = [];

    // 1 hour before release → check today's unapproved
    if (hour === releaseHour - 1) {
      const { data: pending } = await supabase
        .from("poll_calendar")
        .select("id", { count: "exact" })
        .eq("release_date", today)
        .is("release_time", null)
        .in("status", ["draft", "image_pending"]);
      if (pending && pending.length > 0) {
        await notifyAdmins(
          supabase,
          "⚠️ Unapproved polls for today",
          `${pending.length} calendar rows still need approval — release in 1 hour.`,
          { url: "/admin?tab=calendar", date: today }
        );
        fired.push("pre_release_warning");
      }
    }

    // Timed releases: warn about rows due during the next clock hour that still need approval.
    {
      const win = nextHourWindow({ date: today, time: `${String(hour).padStart(2, "0")}:00`, hour });
      const { data: timedPending } = await supabase
        .from("poll_calendar")
        .select("id, release_time")
        .eq("release_date", win.date)
        .gte("release_time", win.from)
        .lte("release_time", win.to)
        .in("status", ["draft", "image_pending"]);
      if (timedPending && timedPending.length > 0) {
        await notifyAdmins(
          supabase,
          "⚠️ Unapproved timed release",
          `${timedPending.length} calendar rows scheduled between ${win.from.slice(0, 5)} and ${win.to.slice(0, 5)} Cairo still need approval.`,
          { url: "/admin?tab=calendar", date: win.date }
        );
        fired.push("timed_pre_release_warning");
      }
    }

    // 8 PM Cairo → tomorrow check
    if (hour === 20) {
      const tomorrowDate = new Date(today + "T00:00:00Z");
      tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
      const tomorrow = tomorrowDate.toISOString().slice(0, 10);
      const { data: approvedTomorrow } = await supabase
        .from("poll_calendar")
        .select("id")
        .eq("release_date", tomorrow)
        .eq("status", "approved");
      if (!approvedTomorrow || approvedTomorrow.length === 0) {
        await notifyAdmins(
          supabase,
          "📭 No polls approved for tomorrow",
          `Tomorrow (${tomorrow}) has no approved calendar entries — recycling will activate.`,
          { url: "/admin?tab=calendar", date: tomorrow }
        );
        fired.push("empty_tomorrow_warning");
      }
    }

    return new Response(JSON.stringify({ ok: true, hour, fired }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("calendar-pre-release-check error", e);
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
