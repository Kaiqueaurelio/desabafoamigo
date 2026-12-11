import { useEffect, useState } from "react";
import { HeartHandshake } from "lucide-react";
import { loadCheckIn, saveKeptPhrase, setCheckInOptIn } from "@/lib/cozy";

/**
 * Fechamento gentil ao encerrar uma conversa (Ella ou voluntário):
 * frase de cuidado, opção de guardar uma frase que ajudou (local, por
 * usuário) e opt-in do check-in do dia seguinte. Sem gamificação.
 */
export function GentleClosing({ userId }: { userId: string | null }) {
  const [phrase, setPhrase] = useState("");
  const [saved, setSaved] = useState(false);
  const [optIn, setOptIn] = useState(false);

  useEffect(() => {
    setOptIn(loadCheckIn(userId).optIn);
  }, [userId]);

  function save() {
    if (saveKeptPhrase(userId, phrase)) {
      setSaved(true);
      setPhrase("");
    }
  }

  function toggleOptIn() {
    const next = !optIn;
    setOptIn(next);
    setCheckInOptIn(userId, next);
  }

  return (
    <section
      aria-label="Fechamento da conversa"
      className="rounded-2xl border border-primary/30 bg-brand-soft/40 p-4"
      role="status"
    >
      <div className="flex items-start gap-3">
        <HeartHandshake className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            Obrigado por confiar. Cuide-se com calma — você pode voltar quando quiser.
          </p>
          {userId && !saved && (
            <div className="mt-3">
              <label htmlFor="kept-phrase" className="text-xs font-medium text-muted-foreground">
                Alguma frase de hoje te ajudou? Guarde aqui para reler na tela inicial (fica só
                neste aparelho).
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                <input
                  id="kept-phrase"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                  maxLength={280}
                  placeholder="Ex.: um dia de cada vez"
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={save}
                  disabled={!phrase.trim()}
                  className="rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  Guardar frase
                </button>
              </div>
            </div>
          )}
          {saved && (
            <p className="mt-2 text-xs text-muted-foreground">
              Frase guardada. Ela aparece na sua tela inicial, só para você.
            </p>
          )}
          {userId && (
            <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={optIn}
                onChange={toggleOptIn}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                Amanhã, ao abrir o app, podem me perguntar como acordei. Sem notificação e sem
                cobrança — só se eu abrir o app.
              </span>
            </label>
          )}
        </div>
      </div>
    </section>
  );
}
