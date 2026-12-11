import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Auditoria da recuperação de senha (lote 6).
 *
 * A troca em si acontece no Supabase Auth (`updateUser` com a sessão do
 * link de recuperação) e a revogação das outras sessões é
 * `signOut({ scope: "others" })` no cliente. Este registro fecha a trilha:
 * quem trocou, quando e se as outras sessões foram revogadas — visível na
 * transparência do próprio usuário (actor = subject).
 *
 * Só o dono da sessão pode registrar o próprio evento e há cota
 * persistente, então não dá para forjar auditoria de terceiros nem
 * inundar o log. Site URL/redirect/SMTP são configuração externa do
 * Supabase Auth e não são tocados aqui.
 */
export const recordPasswordRecovery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ otherSessionsRevoked: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    if (context.isAnonymous) throw new Error("Forbidden");
    const { consumeRateLimitChecks } = await import("./rate-limit");
    await consumeRateLimitChecks([
      {
        bucket: "password-recovery-audit",
        subject: `user:${context.userId}`,
        limit: 5,
        window_seconds: 3600,
        cost: 1,
      },
      {
        bucket: "password-recovery-audit",
        subject: "global",
        limit: 500,
        window_seconds: 3600,
        cost: 1,
      },
    ]);
    const { writeAudit } = await import("./audit-log.server");
    await writeAudit({
      actorId: context.userId,
      action: "auth.password_recovered",
      targetType: "user",
      targetId: context.userId,
      subjectId: context.userId,
      metadata: { other_sessions_revoked: data.otherSessionsRevoked },
    });
    return { ok: true };
  });
