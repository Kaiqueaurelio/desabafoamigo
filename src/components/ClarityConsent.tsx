import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  denyClarity,
  getClarityProjectId,
  isClarityAllowedPath,
  loadClarity,
  loadClarityConsent,
  maskSensitiveElements,
  saveClarityConsent,
  shouldLoadClarity,
  type ClarityConsent,
} from "@/lib/clarity";

/**
 * Banner de consentimento do Microsoft Clarity + carregamento seguro.
 * Sem consentimento explícito, o script do Clarity nunca é carregado.
 * Em rota sensível: nunca carrega, mascara a página inteira e nega o
 * consentimento de analytics se o script já tiver sido carregado antes.
 */
export function ClarityConsent() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [projectId] = useState(getClarityProjectId);
  const [consent, setConsent] = useState<ClarityConsent>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setConsent(loadClarityConsent());
    setReady(true);
  }, []);

  const allowed = isClarityAllowedPath(pathname);

  useEffect(() => {
    if (!ready || !projectId) return;
    if (!allowed) {
      // Rota sensível: máscara total + negação, mesmo se já consentiu antes.
      document.documentElement.setAttribute("data-clarity-mask", "true");
      denyClarity();
      return;
    }
    document.documentElement.removeAttribute("data-clarity-mask");
    if (shouldLoadClarity({ projectId, consent, pathname })) {
      loadClarity(projectId);
      maskSensitiveElements();
      const observer = new MutationObserver(() => maskSensitiveElements());
      observer.observe(document.body, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    if (consent === "denied") denyClarity();
  }, [ready, projectId, consent, pathname, allowed]);

  if (!projectId || !ready || consent !== null || !allowed) return null;

  const choose = (value: Exclude<ClarityConsent, null>) => {
    saveClarityConsent(value);
    setConsent(value);
  };

  return (
    <div
      role="region"
      aria-label="Consentimento de análise de uso"
      data-clarity-mask="true"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-calm)] sm:bottom-6"
    >
      <p className="text-sm font-semibold text-foreground">Podemos melhorar o app com você?</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Com a sua permissão, usamos o Microsoft Clarity para ver mapas de calor e gravações de
        sessão apenas nas páginas públicas e no Relaxar/Apoio — nunca no chat, diário ou conversas,
        e com os campos de texto mascarados. Você pode revogar quando quiser em Minha Privacidade.{" "}
        <Link to="/privacidade" className="font-medium text-primary underline">
          Saiba mais
        </Link>
        .
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-primary min-h-11 px-4"
          onClick={() => choose("granted")}
        >
          Permitir
        </button>
        <button
          type="button"
          className="min-h-11 rounded-full border border-border px-4 text-sm font-medium"
          onClick={() => choose("denied")}
        >
          Não, obrigado
        </button>
      </div>
    </div>
  );
}
