// Server-only helper for sending Web Push notifications.
// Filename ends in `.server.ts` so it is blocked from client bundles.
import webpush from "web-push";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  requireInteraction?: boolean;
  data?: Record<string, unknown>;
};

// Defesa em profundidade: mesmo que uma subscription antiga/forjada esteja
// no banco, o servidor só faz POST para provedores de Web Push conhecidos,
// via HTTPS. Endpoint fora da lista é desativado sem nenhuma requisição.
const PUSH_PROVIDER_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);
const PUSH_PROVIDER_SUFFIXES = [
  ".push.services.mozilla.com",
  ".notify.windows.com",
  ".wns.windows.com",
];
const MAX_SUBSCRIPTIONS_PER_SEND = 5;

function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return (
    PUSH_PROVIDER_HOSTS.has(host) || PUSH_PROVIDER_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}

let configured = false;
function ensureConfigured() {
  if (configured) return;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT || "mailto:admin@desabafo.br";
  if (!pub || !priv) throw new Error("VAPID keys not configured");
  webpush.setVapidDetails(subj, pub, priv);
  configured = true;
}

export async function sendPushToUser(
  supabaseAdmin: SupabaseClient<Database>,
  userId: string,
  payload: PushPayload,
): Promise<{ sent: number; failed: number }> {
  ensureConfigured();
  const { data: subs, error } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .eq("active", true);
  if (error || !subs || subs.length === 0) return { sent: 0, failed: 0 };

  const allowedSubs = subs
    .filter((s: { endpoint: string }) => isAllowedPushEndpoint(s.endpoint))
    .slice(0, MAX_SUBSCRIPTIONS_PER_SEND);
  const blockedIds = subs
    .filter((s: { endpoint: string }) => !isAllowedPushEndpoint(s.endpoint))
    .map((s: { id: string }) => s.id);
  if (blockedIds.length) {
    await supabaseAdmin.from("push_subscriptions").update({ active: false }).in("id", blockedIds);
  }
  if (allowedSubs.length === 0) return { sent: 0, failed: blockedIds.length };

  let sent = 0;
  let failed = blockedIds.length;
  const staleIds: string[] = [];
  const jsonPayload = JSON.stringify(payload);
  const logRows: Array<Record<string, unknown>> = [];

  await Promise.all(
    allowedSubs.map(async (s: { id: string; endpoint: string; p256dh: string; auth: string }) => {
      const host = safeHost(s.endpoint);
      const tail = s.endpoint.slice(-12);
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          jsonPayload,
          { TTL: 3600 },
        );
        sent += 1;
        logRows.push({
          user_id: userId,
          subscription_id: s.id,
          endpoint_host: host,
          endpoint_tail: tail,
          status_code: 201,
          success: true,
          stale: false,
          title: payload.title?.slice(0, 200) ?? null,
          tag: payload.tag ?? null,
        });
      } catch (err: unknown) {
        failed += 1;
        const details =
          err && typeof err === "object"
            ? (err as { statusCode?: unknown; body?: unknown; message?: unknown })
            : {};
        const status = typeof details.statusCode === "number" ? details.statusCode : null;
        const isStale = status === 404 || status === 410;
        if (isStale) staleIds.push(s.id);
        else console.warn("[push] delivery failed", status, details.body);
        logRows.push({
          user_id: userId,
          subscription_id: s.id,
          endpoint_host: host,
          endpoint_tail: tail,
          status_code: status,
          success: false,
          stale: isStale,
          error_body:
            typeof details.body === "string"
              ? details.body.slice(0, 500)
              : (typeof details.message === "string" ? details.message : "unknown").slice(0, 500),
          title: payload.title?.slice(0, 200) ?? null,
          tag: payload.tag ?? null,
        });
      }
    }),
  );

  if (staleIds.length) {
    await supabaseAdmin.from("push_subscriptions").update({ active: false }).in("id", staleIds);
  }

  if (logRows.length) {
    await supabaseAdmin
      .from("push_delivery_log")
      .insert(logRows as unknown as Database["public"]["Tables"]["push_delivery_log"]["Insert"][]);
  }

  return { sent, failed };
}

function safeHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "unknown";
  }
}

export async function sendPushToRole(
  supabaseAdmin: SupabaseClient<Database>,
  role: "admin" | "volunteer" | "user",
  payload: PushPayload,
): Promise<{ recipients: number; sent: number; failed: number }> {
  ensureConfigured();
  const { data: roleRows } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", role as Database["public"]["Enums"]["app_role"]);
  const userIds: string[] = Array.from(
    new Set((roleRows ?? []).map((r: { user_id: string }) => r.user_id)),
  );
  if (!userIds.length) return { recipients: 0, sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  await Promise.all(
    userIds.map(async (uid) => {
      const r = await sendPushToUser(supabaseAdmin, uid, payload);
      sent += r.sent;
      failed += r.failed;
    }),
  );
  return { recipients: userIds.length, sent, failed };
}

export async function sendPushToUsers(
  supabaseAdmin: SupabaseClient<Database>,
  userIds: string[],
  payload: PushPayload,
): Promise<{ recipients: number; sent: number; failed: number }> {
  const unique = Array.from(new Set(userIds));
  let sent = 0;
  let failed = 0;
  await Promise.all(
    unique.map(async (uid) => {
      const r = await sendPushToUser(supabaseAdmin, uid, payload);
      sent += r.sent;
      failed += r.failed;
    }),
  );
  return { recipients: unique.length, sent, failed };
}
