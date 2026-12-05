import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * Guard para rotas /pro/*.
 * Exige sessão autenticada (não anônima), papel "volunteer" (aprovado) ou
 * "admin" e AAL2 (MFA verificado nesta sessão). O nível é lido dos claims
 * via supabase.auth.mfa.getAuthenticatorAssuranceLevel(); se não puder ser
 * confirmado, falha fechado. Sessão em AAL1 vai para /pro/mfa, que desafia
 * o fator existente ou cadastra um novo.
 */
export async function ensureProAal2() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.is_anonymous) throw redirect({ to: "/auth" });

  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);
  const allowed = (roles ?? []).some((r) => r.role === "volunteer" || r.role === "admin");
  if (!allowed) throw redirect({ to: "/inicio" });

  const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || !aal?.currentLevel) throw redirect({ to: "/auth" });
  if (aal.currentLevel !== "aal2") throw redirect({ to: "/pro/mfa" });
}
