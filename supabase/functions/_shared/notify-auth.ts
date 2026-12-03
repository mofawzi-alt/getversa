// Authorization for notification senders.
// A request is allowed when it is either
//  - a database-trigger delivery naming one queued notification_outbox row for
//    this function (claimed atomically, delivered at most once, content taken
//    from the row, never from the caller), or
//  - from the managed scheduler, the service role, or a signed-in admin.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { authorizePublishRequest } from "./publish-auth.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function authorizeNotifyRequest(
  req: Request,
  target: string,
  corsHeaders: Record<string, string>,
): Promise<{ denied: Response } | { payload: any }> {
  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }

  const keys = body && typeof body === "object" ? Object.keys(body) : [];
  if (keys.length === 1 && keys[0] === "outbox_id") {
    const id = String(body.outbox_id);
    const deny = (status: number, msg: string) => ({
      denied: new Response(JSON.stringify({ error: msg }), {
        status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    });
    if (!UUID.test(id)) return deny(400, "Invalid outbox_id");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await db.from("notification_outbox")
      .update({ claimed_at: new Date().toISOString() })
      .eq("id", id).eq("target", target).is("claimed_at", null)
      .gt("created_at", new Date(Date.now() - 15 * 60_000).toISOString())
      .select("payload").maybeSingle();
    if (!data) return deny(401, "Unauthorized");
    return { payload: data.payload };
  }

  const denied = await authorizePublishRequest(req, corsHeaders);
  if (denied) return { denied };
  return { payload: body };
}
