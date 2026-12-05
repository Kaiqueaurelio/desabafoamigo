import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export function RoutePending() {
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-8 sm:px-6"
    >
      <div className="flex items-center gap-3 text-primary">
        <Loader2 aria-hidden className="size-5 animate-spin" />
        <p className="text-sm font-semibold">Carregando…</p>
      </div>
      <div aria-hidden className="mt-8 space-y-4">
        <Skeleton className="h-9 w-2/3 max-w-md" />
        <Skeleton className="h-4 w-1/2 max-w-sm" />
        <div className="grid gap-4 pt-4 sm:grid-cols-2">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
        <Skeleton className="h-24 rounded-2xl" />
      </div>
    </main>
  );
}
