import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";

/** Cabeçalho consistente das páginas públicas: logo+nome e voltar ao início. */
export function PublicPageHeader({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <Link
        to="/"
        aria-label="Desabafo Amigo — página inicial"
        className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Logo responsive priority decorative className="h-10 w-10 shrink-0" />
        <span className="truncate text-sm font-bold text-primary sm:text-base">Desabafo Amigo</span>
      </Link>
      <Link
        to="/"
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar ao início
      </Link>
    </div>
  );
}
