// Guarded PWA registration wrapper.
// Registers only in production, only outside Lovable preview/iframe/dev,
// and supports ?sw=off as a kill switch that unregisters and clears caches.

const APP_SW_PATH = "/sw.js";

function isPreviewHost(host: string): boolean {
  return (
    host.startsWith("id-preview--") ||
    host.startsWith("preview--") ||
    host === "lovableproject.com" ||
    host.endsWith(".lovableproject.com") ||
    host === "lovableproject-dev.com" ||
    host.endsWith(".lovableproject-dev.com") ||
    host === "beta.lovable.dev" ||
    host.endsWith(".beta.lovable.dev")
  );
}

function inIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function unregisterAppSw(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((r) => {
          const url = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || "";
          return url.endsWith(APP_SW_PATH);
        })
        .map((r) => r.unregister()),
    );
  } catch {
    /* ignore */
  }
}

async function purgeAppCaches(): Promise<void> {
  if (!("caches" in window)) return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => /^(workbox|app-html|public-html|app-assets|app-images)/.test(k))
        .map((k) => caches.delete(k)),
    );
  } catch {
    /* ignore */
  }
}

export async function recoverAppFromRootError(): Promise<void> {
  if (typeof window === "undefined") return;

  // Remove apenas o service worker e os caches pertencentes ao app.
  await unregisterAppSw();
  await purgeAppCaches();

  const recoveryUrl = new URL("/auth", window.location.origin);
  recoveryUrl.searchParams.set("sw", "off");
  recoveryUrl.searchParams.set("recovery", "1");
  window.location.replace(recoveryUrl.toString());
}

export async function registerPwa(): Promise<void> {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  const url = new URL(window.location.href);
  const killSwitch = url.searchParams.get("sw") === "off";

  const shouldRefuse =
    !import.meta.env.PROD || inIframe() || isPreviewHost(window.location.hostname) || killSwitch;

  if (shouldRefuse) {
    await unregisterAppSw();
    if (killSwitch) await purgeAppCaches();
    return;
  }

  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForUpdate = false;

    // Um service worker novo ativa com skipWaiting/clients.claim, mas a
    // página já aberta continua executando o JavaScript antigo e pode
    // carregar chunks novos ao navegar, formando uma versão mista.
    // Recarrega uma única vez quando o controle troca numa página que já
    // era controlada pela versão anterior.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      // Reload only after the person accepted the update in PwaUpdatePrompt,
      // and never while a form field holds unsaved text.
      if (!hadController || reloadingForUpdate) return;
      if (sessionStorage.getItem("desabafo-sw-update-accepted") !== "1") return;
      const dirty = Array.from(document.querySelectorAll("textarea,input")).some((el) =>
        (el as HTMLInputElement).value?.trim(),
      );
      if (dirty) return;
      reloadingForUpdate = true;
      sessionStorage.removeItem("desabafo-sw-update-accepted");
      window.location.reload();
    });

    const registration = await navigator.serviceWorker.register(APP_SW_PATH, {
      scope: "/",
      updateViaCache: "none",
    });
    await registration.update().catch(() => undefined);
    // Waiting worker is surfaced by PwaUpdatePrompt; do not force activation.

    let lastUpdateCheck = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastUpdateCheck < 60_000) return;
      lastUpdateCheck = Date.now();
      void registration.update().catch(() => undefined);
    });
  } catch {
    /* ignore */
  }
}

export async function forceUpdateApp(): Promise<void> {
  if (typeof window === "undefined") return;
  const dirty = Array.from(document.querySelectorAll("textarea,input")).some((el) =>
    (el as HTMLInputElement).value?.trim(),
  );
  if (
    dirty &&
    !window.confirm("Há texto não salvo nesta tela. Atualizar agora pode apagá-lo. Continuar?")
  )
    return;
  sessionStorage.setItem("desabafo-sw-update-accepted", "1");
  try {
    const reg = await navigator.serviceWorker?.getRegistration("/");
    await reg?.update();
    const waiting = reg?.waiting;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
      window.setTimeout(() => window.location.reload(), 1200);
      return;
    }
  } catch {
    /* recarrega mesmo assim */
  }
  window.location.reload();
}
