import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { RoutePending } from "@/components/RoutePending";
import { ensurePersistentSession, storedSessionInfo } from "@/lib/sessionPersistence";

// Áreas de apoio onde entrar como convidado é a intenção explícita dos CTAs
// (Ella, voluntário, diário, relaxar...). Fora daqui — conta, privacidade,
// dados, plano, voluntário(a)/pro — rota protegida sem sessão vai para o
// login; nunca criamos convidado silenciosamente para qualquer rota.
const GUEST_ALLOWED_PREFIXES = [
  "/inicio",
  "/ia",
  "/conversar",
  "/minha-fila",
  "/consultas",
  "/consulta",
  "/diario",
  "/apoio",
  "/relaxar",
  "/respirar",
];
function isGuestAllowedPath(pathname: string) {
  return GUEST_ALLOWED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

let roleCache: { userId: string; roles: Array<{ role: string }>; expiresAt: number } | null = null;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const redirectToLogin = () => redirect({ to: "/auth", search: { next: location.pathname } });

    let data: { user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"] };
    let error: Awaited<ReturnType<typeof supabase.auth.getUser>>["error"];

    try {
      // getSession lê a sessão já persistida no aparelho; getUser fazia uma
      // chamada de rede em toda troca de aba e mantinha a tela anterior visível.
      const result = await supabase.auth.getSession();
      data = { user: result.data.session?.user ?? null };
      error = result.error;
    } catch (cause) {
      console.error("[AuthGuard] Falha ao consultar a sessão:", cause);
      throw redirectToLogin();
    }

    // Conta real guardada no aparelho nunca é substituída por convidado
    // por falha temporária de renovação: tenta renovar e, se não der
    // agora, vai ao login preservando a sessão guardada (sem signOut).
    if (!data.user && typeof window !== "undefined") {
      const stored = storedSessionInfo(window.localStorage);
      if (stored.exists && !stored.isAnonymous) {
        const recovered = await ensurePersistentSession(supabase.auth, window.localStorage);
        const recoveredUser = (recovered as { user?: typeof data.user } | null)?.user;
        if (recoveredUser) {
          data = { user: recoveredUser };
          error = null;
        } else {
          throw redirectToLogin();
        }
      }
    }

    // Só as áreas de apoio criam sessão de convidado. As demais rotas
    // protegidas respeitam o login (com retorno para a rota pedida).
    if (!error && !data.user && !isGuestAllowedPath(location.pathname)) {
      throw redirectToLogin();
    }
    if (!error && !data.user) {
      try {
        const guest = await supabase.auth.signInAnonymously();
        if (guest.error || !guest.data.user) {
          throw guest.error ?? new Error("Sessão de convidado indisponível");
        }
        data = { user: guest.data.user };
      } catch (cause) {
        console.warn("[AuthGuard] Não foi possível criar sessão de convidado:", cause);
        throw redirectToLogin();
      }
    }

    if (error || !data.user) throw redirectToLogin();

    // Sessões anônimas podem usar recursos de acolhimento, mas não a área de voluntários.
    const isAnonymous = data.user.is_anonymous === true;
    if (
      isAnonymous &&
      !isGuestAllowedPath(location.pathname) &&
      location.pathname !== "/finalizar-cadastro" &&
      location.pathname !== "/meus-dados" &&
      location.pathname !== "/minha-privacidade" &&
      location.pathname !== "/transparencia" &&
      location.pathname !== "/plano-seguranca" &&
      location.pathname !== "/configuracoes"
    ) {
      // Ex.: /pro/* — visitante não entra; login sem loop (auth não devolve
      // sessão anônima para rota de voluntário).
      throw redirectToLogin();
    }

    // A falha ao consultar papéis não concede privilégios: o usuário segue como
    // usuário comum até que o banco confirme explicitamente uma role privilegiada.
    let roles: Array<{ role: string }> = [];
    const cachedRoles =
      roleCache?.userId === data.user.id && roleCache.expiresAt > Date.now() ? roleCache : null;
    try {
      if (cachedRoles) {
        roles = cachedRoles.roles;
      } else {
        const result = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
        if (result.error) {
          console.warn(
            "[AuthGuard] Consulta de permissões indisponível; aplicando menor privilégio.",
          );
        } else {
          roles = (result.data ?? []) as Array<{ role: string }>;
          roleCache = { userId: data.user.id, roles, expiresAt: Date.now() + 5 * 60_000 };
        }
      }
    } catch (cause) {
      console.warn(
        "[AuthGuard] Falha na consulta de permissões; aplicando menor privilégio:",
        cause,
      );
    }

    const isPro = roles.some((r) => r.role === "volunteer");
    const isAdmin = roles.some((r) => r.role === "admin");
    return { user: data.user, isPro, isAdmin, isAnonymous };
  },
  pendingComponent: RoutePending,
  pendingMs: 400,
  pendingMinMs: 0,
  component: LayoutRoute,
});

function LayoutRoute() {
  const ctx = Route.useRouteContext();
  return (
    <AppShell user={ctx.user} isPro={ctx.isPro} isAdmin={ctx.isAdmin}>
      <Outlet />
    </AppShell>
  );
}
