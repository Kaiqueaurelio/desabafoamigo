import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// Provedores de Web Push conhecidos. Endpoint fora desta lista é recusado
// para o servidor nunca fazer POST em URL arbitrária/interna (SSRF).
const PUSH_PROVIDER_HOSTS = new Set([
  "fcm.googleapis.com", // Chrome/Android (FCM)
  "updates.push.services.mozilla.com", // Firefox
  "web.push.apple.com", // Safari/iOS
]);
const PUSH_PROVIDER_SUFFIXES = [
  ".push.services.mozilla.com",
  ".notify.windows.com", // Edge/Windows (WNS)
  ".wns.windows.com",
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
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

const MAX_ACTIVE_SUBSCRIPTIONS_PER_USER = 5;

const subscribeSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine(isAllowedPushEndpoint, "Provedor de notificações não reconhecido."),
  p256dh: z.string().min(1).max(512),
  auth: z.string().min(1).max(512),
  userAgent: z.string().max(500).optional(),
});

export const getVapidPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env.VAPID_PUBLIC_KEY;
  // Sem o par completo o servidor não consegue enviar push; retornar null
  // permite à interface esconder a promessa em vez de quebrar ao ativar.
  if (!key || !process.env.VAPID_PRIVATE_KEY) return { publicKey: null };
  return { publicKey: key };
});

export const subscribeToPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => subscribeSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Teto de subscriptions ativas por usuário; reativar/atualizar um
    // endpoint já conhecido não conta como novo.
    const { data: existing, error: existingError } = await supabase
      .from("push_subscriptions")
      .select("id, active")
      .eq("user_id", userId)
      .eq("endpoint", data.endpoint)
      .maybeSingle();
    if (existingError) throw existingError;
    if (!existing?.active) {
      const { count, error: countError } = await supabase
        .from("push_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("active", true);
      if (countError) throw countError;
      if ((count ?? 0) >= MAX_ACTIVE_SUBSCRIPTIONS_PER_USER) {
        throw new Error("Limite de aparelhos com notificações atingido.");
      }
    }

    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        user_id: userId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        user_agent: data.userAgent ?? null,
        active: true,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "user_id,endpoint" },
    );
    if (error) throw error;
    return { ok: true };
  });

export const unsubscribeFromPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { endpoint: string }) => z.object({ endpoint: z.string().max(2048) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase
      .from("push_subscriptions")
      .update({ active: false })
      .eq("user_id", userId)
      .eq("endpoint", data.endpoint);
    return { ok: true };
  });

// Limite simples do push de teste: no máximo 3 envios por usuário a cada
// 10 minutos (contado no log de entrega) e 1 por minuto nesta instância.
const testPushLastSentAt = new Map<string, number>();

export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const now = Date.now();
    if (now - (testPushLastSentAt.get(userId) ?? 0) < 60_000) {
      throw new Error("Aguarde um minuto antes de enviar outro teste.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(now - 10 * 60_000).toISOString();
    const { count, error: countError } = await supabaseAdmin
      .from("push_delivery_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("tag", "push-test")
      .gte("created_at", since);
    if (countError) throw countError;
    if ((count ?? 0) >= 3) {
      throw new Error("Limite de testes de notificação atingido. Tente mais tarde.");
    }
    testPushLastSentAt.set(userId, now);

    const { sendPushToUser } = await import("@/lib/push.server");
    const result = await sendPushToUser(supabaseAdmin, userId, {
      title: "Notificações ativas 💙",
      body: "Você vai receber avisos importantes do Desabafo Amigo.",
      url: "/inicio",
      tag: "push-test",
    });
    return result;
  });
