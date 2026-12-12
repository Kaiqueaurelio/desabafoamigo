import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { forceUpdateApp } from "@/lib/pwa-register";

export function UpdateAppButton({ className = "" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void forceUpdateApp();
      }}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted disabled:opacity-60 ${className}`}
    >
      <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />
      {busy ? "Atualizando…" : "Atualizar aplicativo"}
    </button>
  );
}
