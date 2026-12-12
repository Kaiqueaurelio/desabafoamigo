import { Logo } from "@/components/Logo";
import { Skeleton } from "@/components/ui/skeleton";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";

/**
 * Tela de carregamento das rotas.
 *
 * Antes eram só blocos vazios enormes ("Carregando…" + retângulos), o que
 * deixava a espera vaga e feia. Agora mostra a marca (logo + foto da Ella),
 * uma frase concreta do que está sendo preparado e um esqueleto com a forma
 * do conteúdo real da tela inicial: saudação, registro de humor e os dois
 * cartões de conversa — sem blocos vazios gigantes.
 */
export function RoutePending() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-8 sm:px-6"
    >
      <div className="flex items-center gap-3">
        <span className="flex shrink-0 items-center gap-2">
          <Logo size={44} decorative priority className="size-11 rounded-full object-cover" />
          <img
            src={ellaAvatarUrl}
            alt=""
            aria-hidden
            width={44}
            height={44}
            decoding="async"
            className={`size-11 ${ellaAvatarClassName} ring-1 ring-border`}
          />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">Desabafo Amigo</p>
          <p className="text-sm text-muted-foreground">
            Um instante — preparando seu espaço para desabafar com apelido, sem pressa.
          </p>
        </div>
      </div>

      <div aria-hidden className="mt-8">
        {/* Saudação: avatar + nome + frase, como no cartão real do início */}
        <div className="surface-card flex items-center gap-4 p-5 sm:p-6">
          <Skeleton className="size-14 shrink-0 rounded-full sm:size-16" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/5 max-w-48" />
            <Skeleton className="h-3.5 w-3/5 max-w-64" />
          </div>
        </div>

        {/* Registro de humor: título curto + fileira de opções */}
        <div className="mt-6 space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-9 w-20 rounded-full" />
            <Skeleton className="h-9 w-16 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-20 rounded-full" />
          </div>
        </div>

        {/* Dois cartões de conversa: ícone, título, texto e ação */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[0, 1].map((card) => (
            <div key={card} className="surface-card space-y-3 p-5 sm:p-6">
              <Skeleton className="size-12 rounded-full" />
              <Skeleton className="h-4 w-3/5" />
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
