// Server-side notifier for person-to-person events (duels, messages).
// The caller only names a verified app event; recipients, titles, bodies and
// links are derived here from database rows, never taken from the client.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const Body = z.object({
  event: z.enum([
    "duel_created", "duel_accepted", "duel_declined", "duel_cancelled",
    "duel_progress", "message_sent",
  ]),
  duel_id: z.string().uuid().optional(),
  conversation_id: z.string().uuid().optional(),
  category: z.string().trim().min(1).max(60).optional(),
  // "page" keeps the accept-from-list copy used by the duels list screen
  source: z.enum(["list", "detail", "poll"]).optional(),
});

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json(401, { error: "Unauthorized" });
  const URL_ = Deno.env.get("SUPABASE_URL")!;
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: claims, error: cErr } = await userClient.auth.getClaims(auth.slice(7));
  const uid = claims?.claims?.sub as string | undefined;
  if (cErr || !uid || claims?.claims?.role !== "authenticated") return json(401, { error: "Unauthorized" });

  let raw: unknown;
  try { raw = await req.json(); } catch { return json(400, { error: "Invalid JSON" }); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors });
  const b = parsed.data;

  const db = createClient(URL_, SERVICE);
  const name = async (id: string, fallback: string) =>
    ((await db.from("users").select("username").eq("id", id).maybeSingle()).data?.username) || fallback;

  let recipient: string | null = null;
  let title = "", body = "", url = "/play/duels";
  let skipInApp = true;
  let extra: Record<string, unknown> = {};
  let dedupeKey = "";

  if (b.event === "message_sent") {
    if (!b.conversation_id) return json(400, { error: { conversation_id: ["Required"] } });
    const { data: convo } = await db.from("conversations").select("user1_id,user2_id").eq("id", b.conversation_id).maybeSingle();
    if (!convo || (convo.user1_id !== uid && convo.user2_id !== uid)) return json(403, { error: "Forbidden" });
    const { data: msg } = await db.from("messages").select("id,content,message_type,created_at")
      .eq("conversation_id", b.conversation_id).eq("sender_id", uid)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!msg || Date.now() - new Date(msg.created_at).getTime() > 2 * 60_000) return json(409, { error: "No recent message" });
    recipient = convo.user1_id === uid ? convo.user2_id : convo.user1_id;
    const preview = msg.message_type === "poll_share" ? "Shared a poll with you" : (msg.content || "").slice(0, 80);
    title = await name(uid, "Someone");
    body = preview || "Sent you a message";
    url = `/messages/${b.conversation_id}`;
    skipInApp = false;
    extra = { notification_type: "new_message", governance_checked: true };
    dedupeKey = `message:${msg.id}`;
  } else {
    if (!b.duel_id) return json(400, { error: { duel_id: ["Required"] } });
    const { data: d } = await db.from("poll_challenges").select("*").eq("id", b.duel_id).maybeSingle();
    if (!d) return json(404, { error: "Duel not found" });
    const isChallenger = d.challenger_id === uid;
    const isChallenged = d.challenged_id === uid;
    if (!isChallenger && !isChallenged) return json(403, { error: "Forbidden" });
    const me = await name(uid, b.event === "duel_created" ? "A friend" : "Your friend");
    const deep = `/play/duels/${d.id}`;

    if (b.event === "duel_created") {
      if (!isChallenger || d.status !== "pending") return json(409, { error: "Invalid state" });
      recipient = d.challenged_id;
      url = deep;
      if (b.source === "poll") {
        title = `⚔️ ${me} challenged you!`;
        body = `${d.taunt_message ?? ""} • Tap to accept and play.`;
      } else {
        let cat = "";
        if (b.category) {
          const { data: c } = await db.from("categories").select("name").ilike("name", b.category).limit(1).maybeSingle();
          cat = c?.name ?? "";
        }
        title = `⚔️ ${me} challenged you!${cat ? ` · ${cat}` : ""}`;
        body = cat ? `Dared you to a 10-poll ${cat} duel. Tap to accept and play.` : "Dared you to a 10-poll duel. Tap to accept and play.";
      }
    } else if (b.event === "duel_accepted" || b.event === "duel_declined") {
      const want = b.event === "duel_accepted" ? "accepted" : "declined";
      if (!isChallenged || d.status !== want) return json(409, { error: "Invalid state" });
      recipient = d.challenger_id;
      if (want === "accepted") {
        title = `🔥 ${me} accepted your duel!`;
        body = b.source === "detail" ? "Game on — they're playing now." : "Game on — may the best taste win.";
        url = b.source === "detail" ? deep : "/play/duels";
      } else {
        title = `😬 ${me} declined your duel`;
        body = "Maybe next time.";
      }
    } else if (b.event === "duel_cancelled") {
      // Called just before the challenger deletes the pending duel.
      if (!isChallenger || d.status !== "pending") return json(409, { error: "Invalid state" });
      recipient = d.challenged_id;
      title = `❌ ${me} cancelled the duel`;
      body = "They pulled the challenge before you could play.";
    } else {
      // duel_progress: the caller has just saved their final answer.
      const parse = (v: unknown): unknown[] => { try { const a = typeof v === "string" ? JSON.parse(v) : v; return Array.isArray(a) ? a : []; } catch { return []; } };
      const total = (d.poll_ids?.length || 10) as number;
      const mine = parse(isChallenger ? d.challenger_choice : d.challenged_choice);
      if (mine.length < total) return json(409, { error: "Not finished" });
      recipient = isChallenger ? d.challenged_id : d.challenger_id;
      url = deep;
      if (d.status === "completed") {
        const matches = (isChallenger ? d.challenger_score : d.challenged_score) ?? 0;
        title = `🏆 Duel results: ${d.match_rate ?? 0}% match`;
        body = `${me} finished. You matched ${matches}/${total}.`;
        dedupeKey = `duel_results:${d.id}`;
      } else {
        const other = parse(isChallenger ? d.challenged_choice : d.challenger_choice).length;
        title = other === 0 ? `⚔️ ${me} finished the duel` : `⚔️ ${me} finished — you're ${other}/${total}`;
        body = other === 0 ? `They're waiting for you. Tap to start the ${total}-poll duel.` : "Pick up where you left off and see your match rate.";
      }
    }
    if (!dedupeKey) dedupeKey = `${b.event}:${d.id}:${uid}`;
  }

  if (!recipient) return json(409, { error: "No recipient" });

  // Replay protection: each verified event notifies at most once.
  const { error: dupErr } = await db.from("social_event_dispatches").insert({ key: dedupeKey, recipient_id: recipient });
  if (dupErr) {
    if (dupErr.code === "23505") return json(200, { success: true, duplicate: true });
    return json(500, { error: "Could not record event" });
  }

  const resp = await fetch(`${URL_}/functions/v1/send-push-notification`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE}` },
    body: JSON.stringify({ title, body, url, user_ids: [recipient], skip_in_app: skipInApp, ...extra }),
  });
  return json(200, { success: resp.ok });
});
