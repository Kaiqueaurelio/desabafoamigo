import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { enforceRateLimit } from "./rate-limit";

export const createLiveVoiceAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      consent: z.boolean().refine((v) => v === true, { message: "Consentimento necessário." }),
    }),
  )
  .handler(async ({ context }) => {
    await enforceRateLimit(context, "live-voice", { limit: 30, anonymousLimit: 6, cost: 3 });
    const [{ getServerEnv }, { issueLiveVoiceTicket }] = await Promise.all([
      import("./server-env"),
      import("./live-voice-auth"),
    ]);
    const secret = getServerEnv("LOVABLE_API_KEY");
    if (!secret) throw new Error("A voz ao vivo não está configurada no momento.");
    const issued = await issueLiveVoiceTicket(context.userId, secret);
    // Registra o nonce para consumo único no relay (lote 6). Sem registro,
    // o ticket não vale: falha fechada em vez de ticket reutilizável.
    const [{ supabaseAdmin }, { withPendingDatabaseTypes }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("./pending-database-types"),
    ]);
    const { error } = await withPendingDatabaseTypes(supabaseAdmin)
      .from("live_voice_tickets")
      .insert({
        nonce: issued.nonce,
        user_id: context.userId,
        expires_at: new Date(issued.expiresAt).toISOString(),
      });
    if (error) {
      console.error("[live-voice] ticket registration failed:", error.message);
      throw new Error("A voz ao vivo não está disponível no momento. Tente novamente.");
    }
    return { ticket: issued.ticket };
  });
