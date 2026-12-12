/**
 * Microsoft Clarity (mapa de calor / gravação de sessão) — integração segura.
 *
 * Regras inegociáveis para um app de saúde mental:
 * - Project ID público do Desabafo Amigo como padrão (não é segredo: ele vai
 *   no HTML de qualquer site com Clarity). VITE_CLARITY_PROJECT_ID pode
 *   sobrescrever; "off" desliga a integração por completo.
 * - Só carrega após consentimento explícito do usuário (opt-in).
 * - Nunca em rotas sensíveis (chat, conversas, diário, fila, voluntário,
 *   admin, auth, emergência, plano de segurança, dados/privacidade).
 * - Mascaramento máximo: todo input/textarea/select/contenteditable recebe
 *   data-clarity-mask, e a página inteira é mascarada fora das rotas
 *   permitidas. No painel do Clarity, usar também o modo Strict.
 */

export const CLARITY_CONSENT_KEY = "desabafo:clarity-consent";

/**
 * Project ID público do Microsoft Clarity do Desabafo Amigo (criado em
 * 11/12/2026, mascaramento Strict no painel). Não é credencial: o ID aparece
 * no código de instalação público. Fica no código porque o Lovable não
 * oferece variável de ambiente para este valor; a Vercel também o define via
 * VITE_CLARITY_PROJECT_ID.
 */
export const DEFAULT_CLARITY_PROJECT_ID = "zrns9mesqr";

/** Rotas onde o Clarity pode funcionar (com consentimento). */
export const CLARITY_ALLOWED_PATHS = [
  "/",
  "/sobre",
  "/impacto",
  "/privacidade",
  "/apoio",
  "/relaxar",
  "/respirar",
] as const;

export type ClarityConsent = "granted" | "denied" | null;

export function getClarityProjectId(
  env: Record<string, string | undefined> = import.meta.env as Record<string, string | undefined>,
): string | null {
  const configured = env.VITE_CLARITY_PROJECT_ID?.trim();
  // Interruptor de emergência: "off" desliga mesmo com o padrão no código.
  if (configured && /^(off|disabled|none)$/i.test(configured)) return null;
  const id = configured || DEFAULT_CLARITY_PROJECT_ID;
  // IDs do Clarity são alfanuméricos curtos; qualquer outra coisa é erro de
  // configuração e mantém a integração desligada em vez de quebrar a página.
  if (!/^[a-z0-9]{6,20}$/i.test(id)) return null;
  return id;
}

export function isClarityAllowedPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return (CLARITY_ALLOWED_PATHS as readonly string[]).includes(path);
}

export function shouldLoadClarity(args: {
  projectId: string | null;
  consent: ClarityConsent;
  pathname: string;
}): boolean {
  return (
    Boolean(args.projectId) && args.consent === "granted" && isClarityAllowedPath(args.pathname)
  );
}

export function loadClarityConsent(storage?: Pick<Storage, "getItem">): ClarityConsent {
  try {
    const store = storage ?? window.localStorage;
    const value = store.getItem(CLARITY_CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function saveClarityConsent(
  consent: Exclude<ClarityConsent, null>,
  storage?: Pick<Storage, "setItem">,
): void {
  try {
    (storage ?? window.localStorage).setItem(CLARITY_CONSENT_KEY, consent);
  } catch {
    // Sem armazenamento, o consentimento vale só para esta visita.
  }
}

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[][] };

declare global {
  interface Window {
    clarity?: ClarityFn;
  }
}

let loadedProjectId: string | null = null;

function clarityCommand(...args: unknown[]): void {
  try {
    window.clarity?.(...args);
  } catch {
    // Analytics nunca pode quebrar o app.
  }
}

/** Mascara todos os campos editáveis e elementos marcados como sensíveis. */
export function maskSensitiveElements(root: ParentNode = document): void {
  root
    .querySelectorAll(
      "input, textarea, select, [contenteditable='true'], [data-sensitive], [data-clarity-mask]",
    )
    .forEach((el) => el.setAttribute("data-clarity-mask", "true"));
}

export function loadClarity(projectId: string): void {
  if (typeof window === "undefined" || loadedProjectId === projectId) return;
  loadedProjectId = projectId;

  // Fila de comandos + consentimento concedido antes do script chegar.
  if (!window.clarity) {
    const queue: unknown[][] = [];
    const fn = ((...args: unknown[]) => {
      queue.push(args);
    }) as ClarityFn;
    fn.q = queue;
    window.clarity = fn;
  }
  clarityCommand("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });

  maskSensitiveElements();
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  script.dataset.clarityTag = "true";
  document.head.appendChild(script);
}

/** Revoga/nega: avisa o Clarity e apaga os cookies dele neste aparelho. */
export function denyClarity(): void {
  clarityCommand("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  try {
    for (const name of ["_clck", "_clsk"]) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
    }
  } catch {
    // ignore
  }
}
