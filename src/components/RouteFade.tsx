import type { ReactNode } from "react";

/**
 * Micro-animação sutil de entrada para o conteúdo autenticado.
 * CSS puro (lote 7): o shell não importa mais framer-motion só para
 * este fade — a lib fica restrita às rotas que usam animação complexa
 * (ia, respirar, minha-fila, EllaVoiceMode), carregadas sob demanda.
 * `prefers-reduced-motion` e `.a11y-reduce-motion` são respeitados
 * pelas regras globais em styles.css.
 */
export function RouteFade({ children }: { children: ReactNode }) {
  return (
    <div
      className="animate-fade-in-up flex min-h-0 min-w-0 flex-1 flex-col"
      style={{ animationDuration: "220ms" }}
    >
      {children}
    </div>
  );
}
