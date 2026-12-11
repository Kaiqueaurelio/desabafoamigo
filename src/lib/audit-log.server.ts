/**
 * Escrita de auditoria a partir das server functions.
 *
 * Contexto: `log_audit` teve EXECUTE revogado de `authenticated` e os
 * chamadores ignoravam o erro do rpc — a auditoria estava silenciosamente
 * quebrada. O caminho correto agora é `log_audit_service`, uma função
 * SECURITY DEFINER que só aceita chamadas com JWT service_role (migration
 * do lote 5). As server functions a chamam via supabaseAdmin.
 *
 * Regra deste helper: falha de auditoria NUNCA é silenciada. `writeAudit`
 * lança erro; quem chama decide entre abortar a operação ou registrar o
 * erro de forma visível e propagá-lo — nunca `catch {}` vazio nem
 * `.then(() => undefined, () => undefined)`.
 */

export type AuditWriteInput = {
  actorId: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  /** Usuário afetado pela ação (ex.: paciente cuja conversa foi aberta). */
  subjectId?: string | null;
  metadata?: Record<string, unknown>;
};

export async function writeAudit(input: AuditWriteInput): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { withPendingDatabaseTypes } = await import("./pending-database-types");
  const { error } = await withPendingDatabaseTypes(supabaseAdmin).rpc("log_audit_service", {
    _actor_id: input.actorId,
    _action: input.action,
    _target_type: input.targetType ?? null,
    _target_id: input.targetId ?? null,
    _subject_id: input.subjectId ?? null,
    _metadata: (input.metadata ?? {}) as never,
  });
  if (error) {
    console.error("[audit] writeAudit failed:", input.action, error.message);
    throw new Error(`Falha ao registrar auditoria (${input.action}). Tente novamente.`);
  }
}
