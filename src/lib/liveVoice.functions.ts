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
    enforceRateLimit(context, "live-voice", { limit: 10, anonymousLimit: 2 });
    const [{ getServerEnv }, { createLiveVoiceTicket }] = await Promise.all([
      import("./server-env"),
      import("./live-voice-auth"),
    ]);
    const secret = getServerEnv("LOVABLE_API_KEY");
    if (!secret) throw new Error("A voz ao vivo não está configurada no momento.");
    return { ticket: await createLiveVoiceTicket(context.userId, secret) };
  });
