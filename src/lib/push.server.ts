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
    .eq("active", true)
    .order("last_seen_at", { ascending: false })
    .limit(20);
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

export type PushFanoutOptions = {
  /** Teto de destinatários por fan-out (padrão 20). */
  maxRecipients?: number;
  /**
   * Cooldown persistente por destinatário neste bucket: no máximo 1 push
   * a cada `cooldownSeconds` para o mesmo usuário (ex.: aviso de fila
   * nova não vira spam a cada pessoa que entra). Quem está em cooldown é
   * pulado, sem erro.
   */
  cooldownBucket?: string;
  cooldownSeconds?: number;
};

const FANOUT_CONCURRENCY = 5;

async function mapWithConcurrency<T>(
  items: T[],
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(FANOUT_CONCURRENCY, items.length) }, async () => {
      while (index < items.length) {
        const item = items[index];
        index += 1;
        await worker(item);
      }
    }),
  );
}

async function passesCooldown(userId: string, options: PushFanoutOptions): Promise<boolean> {
  if (!options.cooldownBucket || !options.cooldownSeconds) return true;
  try {
    const { consumeRateLimitChecks } = await import("./rate-limit");
    await consumeRateLimitChecks([
      {
        bucket: options.cooldownBucket,
        subject: `user:${userId}`,
        limit: 1,
        window_seconds: options.cooldownSeconds,
        cost: 1,
      },
    ]);
    return true;
  } catch {
    // Em cooldown (ou limitador indisponível): pula este destinatário em
    // vez de derrubar o fan-out inteiro — push é best-effort.
    return false;
  }
}

export async function sendPushToRole(
  supabaseAdmin: SupabaseClient<Database>,
  role: "admin" | "volunteer" | "user",
  payload: PushPayload,
  options: PushFanoutOptions = {},
): Promise<{ recipients: number; sent: number; failed: number; skipped: number }> {
  ensureConfigured();
  const { data: roleRows } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", role as Database["public"]["Enums"]["app_role"])
    .limit(200);
  const userIds: string[] = Array.from(
    new Set((roleRows ?? []).map((r: { user_id: string }) => r.user_id)),
  );
  return sendPushToUsers(supabaseAdmin, userIds, payload, options);
}

export async function sendPushToUsers(
  supabaseAdmin: SupabaseClient<Database>,
  userIds: string[],
  payload: PushPayload,
  options: PushFanoutOptions = {},
): Promise<{ recipients: number; sent: number; failed: number; skipped: number }> {
  // Teto duro de destinatários: fan-out nunca dispara para a base inteira
  // de uma vez, mesmo se o chamador passar uma lista enorme.
  const unique = Array.from(new Set(userIds)).slice(0, options.maxRecipients ?? 20);
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  await mapWithConcurrency(unique, async (uid) => {
    if (!(await passesCooldown(uid, options))) {
      skipped += 1;
      return;
    }
    const r = await sendPushToUser(supabaseAdmin, uid, payload);
    sent += r.sent;
    failed += r.failed;
  });
  return { recipients: unique.length, sent, failed, skipped };
}
