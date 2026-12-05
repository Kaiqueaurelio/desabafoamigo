import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * Guard usado por todas as rotas /admin/*.
 * Regras:
 *  1. Precisa estar autenticado (não anônimo).
 *  2. Precisa ter papel "admin".
 *  3. Precisa estar em AAL2 (MFA verificado nesta sessão).
 *
 * O nível é lido dos claims da sessão via
 * supabase.auth.mfa.getAuthenticatorAssuranceLevel(). Se o nível não puder
 * ser confirmado (erro/claim ausente), o guard falha fechado e volta ao
 * login. Quem está em AAL1 é enviado para /admin/mfa (desafio ou cadastro
 * do fator) — exceto quando allowMfaEnroll é usado por uma tela que fará
 * o cadastro, caso em que retorna needsEnroll=true sem liberar o painel.
 */
export async function ensureAdminAal2(opts: { allowMfaEnroll?: boolean } = {}) {
  const { data: userRes, error } = await supabase.auth.getUser();
  if (error || !userRes.user || userRes.user.is_anonymous) {
    throw redirect({ to: "/admin/login" });
  }
  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userRes.user.id)
    .eq("role", "admin");
  if (!roles || roles.length === 0) {
    throw redirect({ to: "/admin/login" });
  }

  const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || !aal?.currentLevel) {
    throw redirect({ to: "/admin/login" });
  }
  if (aal.currentLevel !== "aal2") {
    const hasVerifiedFactor = aal.nextLevel === "aal2";
    if (!hasVerifiedFactor && opts.allowMfaEnroll) {
      return { user: userRes.user, needsEnroll: true };
    }
    throw redirect({ to: "/admin/mfa" });
  }

  return { user: userRes.user, needsEnroll: false };
}
