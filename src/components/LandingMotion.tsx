import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from "react";

/**
 * Animações da landing sem framer-motion (lote 7 — performance).
 * A landing é a rota pública mais acessada; importar a lib de animação
 * só para fade/slide custava o chunk compartilhado dela (~121 KB raw)
 * no primeiro carregamento. Aqui o efeito é CSS transition +
 * IntersectionObserver, respeitando prefers-reduced-motion e o toggle
 * `.a11y-reduce-motion` (as regras globais em styles.css zeram a
 * duração das transições nesses casos).
 */

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("a11y-reduce-motion"))
  );
}

/** Revela o container uma única vez ao entrar em vista. */
function useInViewOnce<T extends HTMLElement>(margin = "-80px") {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return { ref, visible };
}

type MotionItemInternalProps = {
  /** Injetados por MotionStagger via cloneElement. */
  _visible?: boolean;
  _delay?: number;
};

/** Container que aplica stagger nos filhos ao entrar em vista. */
export function MotionStagger({
  children,
  className,
  delayChildren = 0.03,
  stagger = 0.055,
}: {
  children: React.ReactNode;
  className?: string;
  delayChildren?: number;
  stagger?: number;
}) {
  const { ref, visible } = useInViewOnce<HTMLDivElement>();
  return (
    <div ref={ref} className={className}>
      {Children.map(children, (child, index) =>
        isValidElement(child)
          ? cloneElement(child as React.ReactElement<MotionItemInternalProps>, {
              _visible: visible,
              _delay: delayChildren + index * stagger,
            })
          : child,
      )}
    </div>
  );
}

/** Item filho de MotionStagger com fade + slide up. */
export function MotionItem({
  children,
  className,
  y = 12,
  as = "div",
  _visible = true,
  _delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  y?: number;
  as?: "div" | "li" | "figure" | "article";
} & MotionItemInternalProps) {
  const Tag = as;
  return (
    <Tag
      className={className}
      style={{
        opacity: _visible ? 1 : 0,
        transform: _visible ? "translateY(0)" : `translateY(${y}px)`,
        transition: `opacity 0.45s cubic-bezier(0.22, 0.9, 0.28, 1) ${_delay}s, transform 0.45s cubic-bezier(0.22, 0.9, 0.28, 1) ${_delay}s`,
      }}
    >
      {children}
    </Tag>
  );
}

/** Rola suavemente pra âncora respeitando reduce-motion. */
export function useSmoothAnchors() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      const a = t?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute("href")?.slice(1);
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      history.pushState(null, "", `#${id}`);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);
}
