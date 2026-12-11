import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Verificação server-side de AAL2 (segundo fator) para server functions.
 *
 * Os guards de rota (adminGuard/proGuard) só protegem a UI: um cliente em
 * AAL1 (só senha) ainda podia chamar as server functions e as APIs do
 * Supabase diretamente. `requireSupabaseAuth` já valida o JWT e expõe os
 * claims — incluindo `aal` — no contexto; este helper exige `aal2` antes de
 * qualquer ação sensível. Não confia em nada vindo do corpo da requisição.
 *
 * Falha fechada: sem claim `aal2`, lança erro e a ação não acontece.
 */

export type Aal2Context = {
  supabase: SupabaseClient<Database>;
  userId: string;
  claims?: unknown;
};

export function assertAal2(context: { claims?: unknown }): void {
  const aal = (context.claims as { aal?: unknown } | null | undefined)?.aal;
  if (aal !== "aal2") {
    throw new Error("Confirme o segundo fator (MFA) para esta ação.");
  }
}

async function hasRole(
  supabase: SupabaseClient<Database>,
  userId: string,
  role: "admin" | "volunteer",
): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: role,
  });
  if (error) throw new Error("Não foi possível validar a permissão.");
  return data === true;
}

/** Exige papel admin E sessão AAL2. */
export async function assertAdminAal2(context: Aal2Context): Promise<void> {
  assertAal2(context);
  if (!(await hasRole(context.supabase, context.userId, "admin"))) {
    throw new Error("Acesso permitido somente a administradores.");
  }
}

/** Exige papel volunteer ou admin E sessão AAL2. */
export async function assertVolunteerOrAdminAal2(
  context: Aal2Context,
): Promise<{ isAdmin: boolean }> {
  assertAal2(context);
  const [isAdmin, isVolunteer] = await Promise.all([
    hasRole(context.supabase, context.userId, "admin"),
    hasRole(context.supabase, context.userId, "volunteer"),
  ]);
  if (!isAdmin && !isVolunteer) {
    throw new Error("Somente voluntários e administradores podem fazer isto.");
  }
  return { isAdmin };
}
