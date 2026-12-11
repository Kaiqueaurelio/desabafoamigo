import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Funções antigas de exportar/apagar conta SEM reconfirmação de senha.
 * Neutralizadas: o caminho válido é o fluxo LGPD em Meus dados
 * (src/lib/lgpd.functions.ts), com senha ou confirmação de visitante.
 */
const disabled = () => {
  throw new Error("Use a página Meus dados para exportar ou excluir sua conta.");
};

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => disabled());

export const exportMyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => disabled());
