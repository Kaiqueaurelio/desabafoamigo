import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Wind, X } from "lucide-react";
import { useFocusTrap } from "@/lib/useFocusTrap";

// Ciclo 4-7-8: inspira 4s, segura 7s, solta 8s.
type Phase = { label: string; seconds: number; scale: number };
const PHASES: Phase[] = [
  { label: "Inspire pelo nariz", seconds: 4, scale: 1 },
  { label: "Segure o ar", seconds: 7, scale: 1 },
  { label: "Solte pela boca", seconds: 8, scale: 0.6 },
];

export function BreathingButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground transition hover:border-primary/40"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-primary">
          <Wind className="size-4" />
        </span>
        <span className="text-left">
          <span className="block text-sm font-semibold">Respiração guiada</span>
          <span className="block text-[11px] text-muted-foreground">Pausa guiada de 1 minuto</span>
        </span>
      </button>
      {open && <BreathingModal onClose={() => setOpen(false)} />}
    </>
  );
}

function BreathingModal({ onClose }: { onClose: () => void }) {
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [remaining, setRemaining] = useState(PHASES[0].seconds);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const done = elapsed >= 60;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        if (next >= 60) setRunning(false);
        return Math.min(60, next);
      });
      setRemaining((r) => {
        if (r > 1) return r - 1;
        setPhaseIdx((i) => (i + 1) % PHASES.length);
        return 0;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    setRemaining(PHASES[phaseIdx].seconds);
  }, [phaseIdx]);

  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panelRef, { onEscape: onClose });

  const phase = PHASES[phaseIdx];
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="breathing-title"
    >
      <div
        ref={panelRef}
        className="relative w-full max-w-sm rounded-xl border border-border bg-card p-8 text-center"
      >
        <button
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-3 top-3 rounded-full p-2 text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
        <p id="breathing-title" className="text-xs uppercase tracking-wider text-muted-foreground">
          Respiração 4-7-8 · 1 minuto
        </p>
        <div className="my-8 grid place-items-center">
          <div
            className="grid size-48 place-items-center rounded-full border border-primary/25 bg-brand-soft text-primary transition-transform ease-in-out"
            style={{
              transform: `scale(${running ? phase.scale : 0.85})`,
              transitionDuration: running ? `${phase.seconds}s` : "300ms",
            }}
          >
            <span className="text-4xl font-bold">{remaining || phase.seconds}</span>
          </div>
        </div>
        <p aria-live="polite" className="text-lg font-semibold text-foreground">
          {done ? "Pausa concluída" : phase.label}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {running
            ? "Acompanhe a contagem."
            : started
              ? "Pausado. Continue quando quiser."
              : "Toque em iniciar quando estiver pronto(a)."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (done) {
                setElapsed(0);
                setPhaseIdx(0);
                setRemaining(PHASES[0].seconds);
              }
              setStarted(true);
              setRunning((value) => !value);
            }}
            className="btn-primary inline-flex items-center gap-2 text-sm"
          >
            {running ? <Pause className="size-4" /> : <Play className="size-4" />}
            {running ? "Pausar" : done ? "Fazer novamente" : started ? "Continuar" : "Iniciar"}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setStarted(false);
              setPhaseIdx(0);
              setElapsed(0);
              setRemaining(PHASES[0].seconds);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <RotateCcw className="size-4" /> Recomeçar
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
