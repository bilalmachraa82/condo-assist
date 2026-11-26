// Shared access guard for internal edge functions.
// Allows: (1) server-to-server calls with the service role key,
//         (2) scheduled jobs presenting the private x-cron-secret,
//         (3) signed-in administrators.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export function escapeHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function maskEmail(e: unknown): string {
  const s = String(e ?? "");
  const [u, d] = s.split("@");
  if (!d) return "***";
  return `${u.slice(0, 1)}***@${d}`;
}

export async function requireAdminOrInternal(
  req: Request,
  corsHeaders: Record<string, string> = {},
): Promise<Response | null> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const deny = (status: number, error: string) =>
    new Response(JSON.stringify({ error }), {
      status,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token && token === serviceKey) return null;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const cronSecret = req.headers.get("x-cron-secret");
  if (cronSecret) {
    const { data } = await admin.rpc("verify_cron_secret", { p_secret: cronSecret });
    if (data === true) return null;
    return deny(401, "Unauthorized");
  }

  if (!token) return deny(401, "Unauthorized");
  const { data: userData, error } = await admin.auth.getUser(token);
  if (error || !userData?.user) return deny(401, "Unauthorized");
  const { data: role } = await admin
    .from("user_roles").select("role")
    .eq("user_id", userData.user.id).eq("role", "admin").maybeSingle();
  if (!role) return deny(403, "Forbidden");
  return null;
}
