import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PwaUpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const updateRequested = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    let installingWorker: ServiceWorker | null = null;

    const checkWaiting = () => {
      if (!disposed && registration?.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(registration.waiting);
        setDismissed(false);
      }
    };
    const onControllerChange = () => {
      if (!disposed && updateRequested.current) window.location.reload();
    };
    const onUpdateFound = () => {
      installingWorker = registration?.installing ?? null;
      installingWorker?.addEventListener("statechange", checkWaiting);
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    // Checa versão nova ao voltar o foco e periodicamente, sem recarregar sozinho.
    const checkForUpdate = () => {
      if (document.visibilityState !== "visible") return;
      void registration?.update().catch(() => undefined);
      checkWaiting();
    };
    const interval = window.setInterval(checkForUpdate, 15 * 60_000);
    window.addEventListener("focus", checkForUpdate);
    document.addEventListener("visibilitychange", checkForUpdate);
    navigator.serviceWorker
      .getRegistration("/")
      .then((reg) => {
        if (disposed || !reg) return;
        registration = reg;
        checkWaiting();
        reg.addEventListener("updatefound", onUpdateFound);
        reg.waiting?.addEventListener("statechange", checkWaiting);
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      registration?.removeEventListener("updatefound", onUpdateFound);
      installingWorker?.removeEventListener("statechange", checkWaiting);
      registration?.waiting?.removeEventListener("statechange", checkWaiting);
      window.clearInterval(interval);
      window.removeEventListener("focus", checkForUpdate);
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);

  if (!waitingWorker || dismissed) return null;

  function updateNow() {
    if (!waitingWorker) return;
    const dirty = Array.from(document.querySelectorAll("textarea,input")).some((el) =>
      (el as HTMLInputElement).value?.trim(),
    );
    if (
      dirty &&
      !window.confirm("Há texto não salvo nesta tela. Atualizar agora pode apagá-lo. Continuar?")
    )
      return;
    sessionStorage.setItem("desabafo-sw-update-accepted", "1");
    updateRequested.current = true;
    setUpdating(true);
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-[100] mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-primary/20 bg-card p-3 shadow-lg sm:inset-x-auto sm:bottom-5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Nova versão do app disponível</p>
        <p className="text-xs text-muted-foreground">
          Atualize quando terminar o que está escrevendo; texto não salvo pode ser perdido ao
          recarregar.
        </p>
      </div>
      <Button size="sm" onClick={updateNow} disabled={updating} className="shrink-0">
        <RefreshCw className={updating ? "mr-1 size-4 animate-spin" : "mr-1 size-4"} />
        {updating ? "Atualizando…" : "Atualizar"}
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dispensar aviso de atualização"
        className="rounded-md p-1 text-muted-foreground hover:bg-muted"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
