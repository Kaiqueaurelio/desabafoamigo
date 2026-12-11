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

// Teto de aparelhos ativos é aplicado no banco (register_push_subscription).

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
    const { userId } = context;
    // Escrita direta do cliente em push_subscriptions foi revogada (lote 6):
    // o registro passa pela RPC service_role, que repete allowlist e teto
    // de 5 aparelhos no banco com lock por usuário — insert direto via API
    // não contorna mais nada.
    const [{ supabaseAdmin }, { withPendingDatabaseTypes }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("./pending-database-types"),
    ]);
    const { error } = await withPendingDatabaseTypes(supabaseAdmin).rpc(
      "register_push_subscription",
      {
        _user_id: userId,
        _endpoint: data.endpoint,
        _p256dh: data.p256dh,
        _auth: data.auth,
        _user_agent: data.userAgent ?? null,
      },
    );
    if (error) {
      if (error.message.includes("push_subscription_limit")) {
        throw new Error("Limite de aparelhos com notificações atingido.");
      }
      throw error;
    }
    return { ok: true };
  });

export const unsubscribeFromPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { endpoint: string }) => z.object({ endpoint: z.string().max(2048) }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .update({ active: false })
      .eq("user_id", userId)
      .eq("endpoint", data.endpoint);
    if (error) throw error;
    return { ok: true };
  });

// Push de teste: cota persistente (lote 6) de 3 envios por usuário a cada
// 10 minutos, consumida atomicamente — sem Map em memória por instância e
// sem corrida na contagem do log de entrega.
export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { consumeRateLimitChecks } = await import("./rate-limit");
    await consumeRateLimitChecks([
      {
        bucket: "push-test",
        subject: `user:${userId}`,
        limit: 3,
        window_seconds: 600,
        cost: 1,
      },
      { bucket: "push-test", subject: "global", limit: 300, window_seconds: 600, cost: 1 },
    ]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { sendPushToUser } = await import("@/lib/push.server");
    return sendPushToUser(supabaseAdmin, userId, {
      title: "Notificações ativas 💙",
      body: "Você vai receber avisos importantes do Desabafo Amigo.",
      url: "/inicio",
      tag: "push-test",
    });
  });
