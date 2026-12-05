import { createFileRoute } from "@tanstack/react-router";

// Endpoint chamado pelo agendador uma vez ao dia.
// Autenticação: segredo próprio de cron (CRON_SECRET), enviado no header
// "x-cron-secret" ou "Authorization: Bearer <segredo>". A chave pública do
// Supabase nunca autentica este endpoint. Sem CRON_SECRET configurado (ou
// curto demais), o endpoint falha fechado.
function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  let diff = aBytes.length ^ bBytes.length;
  const length = Math.max(aBytes.length, bBytes.length);
  for (let i = 0; i < length; i++) {
    diff |=
      (aBytes[i % Math.max(aBytes.length, 1)] ?? 0) ^ (bBytes[i % Math.max(bBytes.length, 1)] ?? 0);
  }
  return diff === 0;
}

function isAuthorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.length < 32) return false;
  const headerSecret = request.headers.get("x-cron-secret");
  const authorization = request.headers.get("authorization");
  const bearerSecret = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  const provided = headerSecret ?? bearerSecret;
  if (!provided) return false;
  return constantTimeEqual(provided, expected);
}

export const Route = createFileRoute("/api/public/hooks/daily-maintenance")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAuthorized(request)) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin.rpc("run_daily_maintenance");
          if (error) throw error;
          return new Response(JSON.stringify({ ok: true, result: data }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("daily-maintenance error:", message);
          return new Response(JSON.stringify({ ok: false, error: "maintenance failed" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
