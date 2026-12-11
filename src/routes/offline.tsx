import { createFileRoute } from "@tanstack/react-router";
import { WifiOff } from "lucide-react";
import { PublicPageHeader } from "@/components/PublicPageHeader";

export const Route = createFileRoute("/offline")({
  component: OfflinePage,
  head: () => ({
    meta: [
      { title: "Sem conexão — Desabafo Amigo" },
      { name: "description", content: "Você está sem conexão no momento." },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-3xl">
        <PublicPageHeader />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center text-center">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-brand-soft text-primary">
          <WifiOff className="size-8" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Você está sem conexão</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Conversas precisam de internet. O diário guarda registros neste aparelho e sincroniza
          quando a conexão voltar.
        </p>
        <button onClick={() => location.reload()} className="btn-primary mt-6">
          Tentar novamente
        </button>
        <div className="mt-8 rounded-xl border border-border bg-card p-4 text-sm">
          <p className="font-semibold text-foreground">Precisa de ajuda agora?</p>
          <p className="mt-2 flex flex-wrap justify-center gap-3">
            <a className="underline" href="tel:188">
              CVV 188
            </a>
            <a className="underline" href="tel:192">
              SAMU 192
            </a>
            <a className="underline" href="tel:190">
              Polícia 190
            </a>
            <a className="underline" href="tel:193">
              Bombeiros 193
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
