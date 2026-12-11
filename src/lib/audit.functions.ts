import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { withPendingDatabaseTypes } from "./pending-database-types";

export type AuditItem = {
  id: string;
  action: string;
  created_at: string;
  role: "actor" | "target";
};

type AuditRow = {
  id: string;
  action: string;
  created_at: string;
  actor_id: string | null;
  target_id: string | null;
  subject_id: string | null;
};

/**
 * Mapeia uma linha de audit_log para o item de transparência do usuário.
 * O usuário é "actor" quando fez a ação e "target" quando foi afetado por
 * ela — como alvo direto (target_id) ou como sujeito (subject_id, ex.:
 * paciente cuja conversa foi aberta por um voluntário ou escalonada).
 */
export function toAuditItem(row: AuditRow, userId: string): AuditItem {
  return {
    id: row.id,
    action: row.action,
    created_at: row.created_at,
    role: row.actor_id === userId ? "actor" : "target",
  };
}

/**
 * Retorna eventos do audit_log em que o usuário aparece como ator, alvo
 * direto OU sujeito. Usado no painel "Transparência" do usuário (LGPD
 * art. 9º). Abertura de conversa (conversation.opened) e escalonamento
 * (crisis.raise) chegam aqui via subject_id = paciente.
 */
export const getMyAuditTrail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AuditItem[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { userId } = context;

    const { data, error } = await withPendingDatabaseTypes(supabaseAdmin)
      .from("audit_log")
      .select("id, action, created_at, actor_id, target_id, subject_id")
      .or(`actor_id.eq.${userId},target_id.eq.${userId},subject_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);

    return (data ?? []).map((r) => toAuditItem(r, userId));
  });
