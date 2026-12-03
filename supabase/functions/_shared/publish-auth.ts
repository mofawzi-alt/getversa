// Authorization for publishing/release endpoints.
// Allowed callers: managed scheduler (LOVABLE_CRON_SECRET), internal server
// calls (service role key), or a signed-in user holding the admin role.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { authenticateCronRequest } from "./cron-auth.ts";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();

export async function authorizePublishRequest(
  req: Request,
  corsHeaders: Record<string, string>,
): Promise<Response | null> {
  const deny = (status: number, msg: string) =>
    new Response(JSON.stringify({ error: msg }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const header = req.headers.get("authorization") ?? "";
  const token = /^Bearer ([^\s,]+)$/.exec(header)?.[1];
  if (!token) return deny(401, "Unauthorized");

  // 1) Managed scheduler
  if (Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null) return null;

  // 2) Internal server-to-server call
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (serviceKey && timingSafeEqual(digest(token), digest(serviceKey))) return null;

  // 3) Signed-in admin
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data?.user) return deny(401, "Unauthorized");
  const admin = createClient(url, serviceKey!);
  const { data: role } = await admin
    .from("user_roles").select("role").eq("user_id", data.user.id).eq("role", "admin").maybeSingle();
  if (!role) return deny(403, "Forbidden");
  return null;
}
