import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  useRouter,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { SkipLink } from "@/components/SkipLink";
import { PwaUpdatePrompt } from "@/components/PwaUpdatePrompt";
import { OfflineSyncStatus } from "@/components/OfflineSyncStatus";
import { ClarityConsent } from "@/components/ClarityConsent";
import { Logo } from "@/components/Logo";
import { UpdateAppButton } from "@/components/UpdateAppButton";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { recoverAppFromRootError, registerPwa } from "@/lib/pwa-register";
import { supabase } from "@/integrations/supabase/client";
import { applyA11yPrefs, loadA11yPrefs } from "@/lib/a11y";
import { applyTheme, loadTheme, watchSystemTheme } from "@/lib/theme";
import { installSessionKeeper } from "@/lib/sessionPersistence";

const ORG_JSONLD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Desabafo Amigo",
  url: "https://desabafoamigo.lovable.app",
  logo: "https://desabafoamigo.lovable.app/icon-512.png",
  description: "Escuta acolhedora por voluntários aprovados, via mensagens de texto.",
  sameAs: [],
});

function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <Logo className="mx-auto h-20 w-20" />
        <h1 className="mt-4 text-2xl font-semibold text-foreground">Essa página mudou de lugar</h1>
        <p className="mt-2 text-muted-foreground">
          Pode ser um link antigo do app instalado. Volte ao início ou atualize o aplicativo.
        </p>
        <UpdateAppButton className="mt-4 justify-center border border-primary/30 bg-brand-soft font-semibold text-primary" />
        <Link to="/" className="mt-6 inline-block btn-primary">
          Voltar ao início
        </Link>
        <p className="mt-6 text-sm text-muted-foreground">
          Em emergência: CVV{" "}
          <a className="font-semibold text-primary" href="tel:188">
            188
          </a>
          , SAMU{" "}
          <a className="font-semibold text-primary" href="tel:192">
            192
          </a>
          , Polícia{" "}
          <a className="font-semibold text-primary" href="tel:190">
            190
          </a>
          .
        </p>
      </div>
    </div>
  );
}

function ErrorComponent({ error }: ErrorComponentProps) {
  useEffect(() => {
    console.error("[Desabafo Amigo] Falha na raiz do aplicativo:", error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-center shadow-[var(--shadow-calm)] sm:p-8">
        <h1 className="text-xl font-semibold text-foreground">
          Não foi possível abrir o aplicativo
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Uma falha impediu o carregamento. Vamos tentar recuperar a versão mais recente do
          aplicativo.
        </p>
        <button
          type="button"
          onClick={() => void recoverAppFromRootError()}
          className="btn-primary mt-6 w-full"
        >
          Recuperar aplicativo e tentar novamente
        </button>
        <a
          href="/?sw=off"
          className="mt-4 inline-flex min-h-11 items-center justify-center text-sm font-medium text-primary underline underline-offset-4"
        >
          Abrir a página inicial
        </a>
        <p className="mt-4 text-xs text-muted-foreground">
          Se o problema continuar, tente abrir o aplicativo novamente pelo navegador.
        </p>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Desabafo Amigo — sua voz merece ser ouvida" },
      {
        name: "description",
        content:
          "Um espaço confiável para conversar por mensagem com voluntários aprovados pela equipe. Seu apelido é gerado pelo app — sua identidade fica protegida.",
      },
      { name: "theme-color", content: "#0F2A47" },
      { property: "og:title", content: "Desabafo Amigo — sua voz merece ser ouvida" },
      {
        property: "og:description",
        content:
          "Um espaço confiável para conversar por mensagem com voluntários aprovados pela equipe. Seu apelido é gerado pelo app — sua identidade fica protegida.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "referrer", content: "no-referrer" },
      // CSP and the other security headers are emitted as real response
      // headers by src/start.ts middleware (with a per-response script nonce). A meta
      // CSP cannot express frame-ancestors/reporting and previously forced
      // unsafe-inline/unsafe-eval allowances.
      { name: "twitter:title", content: "Desabafo Amigo — sua voz merece ser ouvida" },
      {
        name: "twitter:description",
        content:
          "Um espaço confiável para conversar por mensagem com voluntários aprovados pela equipe. Seu apelido é gerado pelo app — sua identidade fica protegida.",
      },
      {
        property: "og:image",
        content: "https://desabafoamigo.lovable.app/icon-512.png",
      },
      {
        name: "twitter:image",
        content: "https://desabafoamigo.lovable.app/icon-512.png",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
    scripts: [{ type: "application/ld+json", children: ORG_JSONLD }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const themeInit = `try{var a=JSON.parse(localStorage.getItem('desabafo:a11y')||'{}');var c=document.documentElement.classList;if(a.highContrast)c.add('a11y-hc');if(a.dyslexia)c.add('a11y-dyslexia');if(a.largeText)c.add('a11y-large');if(a.reduceMotion)c.add('a11y-reduce-motion');var t=localStorage.getItem('desabafo:theme');var n=localStorage.getItem('desabafo:night-warm');var h=new Date().getHours();var night=n==='on'||(n!=='off'&&(h>=19||h<6));var d=t!=='light'&&(t==='dark'||night||window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)c.add('dark');if(d&&night)c.add('night-warm');}catch(e){}`;
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <SkipLink />
        {children}
        <Toaster position="top-center" richColors closeButton />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => {
    let unwatch = () => {};
    let unsubscribeAuth = () => {};
    // Logado até sair manualmente: renova a sessão guardada na abertura,
    // ao voltar ao app e quando a internet volta; falha nunca desloga.
    let stopSessionKeeper = () => {};
    try {
      stopSessionKeeper = installSessionKeeper(supabase.auth);
    } catch (error) {
      console.warn("[App] Sessão persistente indisponível:", error);
    }

    // Preferências e integrações auxiliares nunca devem derrubar a aplicação inteira.
    try {
      applyA11yPrefs(loadA11yPrefs());
      applyTheme(loadTheme());
      unwatch = watchSystemTheme();
    } catch (error) {
      console.error("[App] Não foi possível inicializar preferências visuais:", error);
    }

    void import("@/lib/errorTracking")
      .then((m) => m.installErrorTracking())
      .catch((error) => console.warn("[App] Rastreamento de erros indisponível:", error));
    void registerPwa().catch((error) =>
      console.warn("[App] Registro offline indisponível:", error),
    );

    // A indisponibilidade do Supabase não pode impedir a página pública ou o login
    // de serem renderizados. As operações autenticadas tratam a falha em seus próprios fluxos.
    try {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          void router.invalidate().catch((error) => {
            console.warn(
              "[App] Não foi possível atualizar as rotas após mudança de sessão:",
              error,
            );
          });
          if (event !== "SIGNED_OUT") {
            void queryClient.invalidateQueries().catch((error) => {
              console.warn(
                "[App] Não foi possível atualizar os dados após mudança de sessão:",
                error,
              );
            });
          }
        }
      });
      unsubscribeAuth = () => data.subscription.unsubscribe();
    } catch (error) {
      console.error(
        "[App] Serviço de autenticação indisponível; mantendo a navegação pública:",
        error,
      );
    }

    return () => {
      unsubscribeAuth();
      stopSessionKeeper();
      unwatch();
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <PwaUpdatePrompt />
      <OfflineSyncStatus />
      <ClarityConsent />
      <Outlet />
    </QueryClientProvider>
  );
}
