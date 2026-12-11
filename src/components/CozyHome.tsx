import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Heart, MoonStar, NotebookPen, Play, X } from "lucide-react";
import {
  ARRIVAL_OPTIONS,
  completeCheckIn,
  greetingForHour,
  loadCheckIn,
  loadFavoriteAudioIds,
  loadKeptPhrase,
  loadLastAudio,
  shouldAskCheckIn,
  type LastAudio,
} from "@/lib/cozy";

/**
 * Chegada acolhedora + continuar de onde parou + check-in do dia seguinte.
 * Tudo local ao aparelho e isolado por usuário (ver src/lib/cozy.ts).
 */
export function CozyHome({ userId, alias }: { userId: string; alias: string }) {
  const [greeting, setGreeting] = useState("");
  const [lastAudio, setLastAudio] = useState<LastAudio | null>(null);
  const [favCount, setFavCount] = useState(0);
  const [keptPhrase, setKeptPhrase] = useState("");
  const [askCheckIn, setAskCheckIn] = useState(false);
  const [checkInDone, setCheckInDone] = useState(false);

  useEffect(() => {
    setGreeting(greetingForHour(new Date().getHours()));
    setLastAudio(loadLastAudio(userId));
    setFavCount(loadFavoriteAudioIds(userId).length);
    setKeptPhrase(loadKeptPhrase(userId));
    setAskCheckIn(shouldAskCheckIn(loadCheckIn(userId)));
  }, [userId]);

  function answerCheckIn() {
    completeCheckIn(userId);
    setAskCheckIn(false);
    setCheckInDone(true);
  }

  const hasContinue = Boolean(lastAudio || favCount > 0 || keptPhrase);

  return (
    <>
      {askCheckIn && (
        <section
          aria-label="Check-in de hoje"
          className="mt-6 rounded-2xl border border-primary/30 bg-brand-soft/40 p-5"
        >
          <div className="flex items-start gap-3">
            <MoonStar className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-foreground">
                Como você acordou hoje{alias ? `, ${alias}` : ""}?
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Você pediu para a gente perguntar. Sem cobrança: responda só se quiser, ou dispense
                e seguimos o dia.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to="/diario"
                  onClick={answerCheckIn}
                  className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  Escrever no diário
                </Link>
                <Link
                  to="/ia"
                  onClick={answerCheckIn}
                  className="rounded-full border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-brand-soft"
                >
                  Conversar com a Ella
                </Link>
                <button
                  type="button"
                  onClick={answerCheckIn}
                  className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                >
                  Agora não
                </button>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dispensar check-in"
              onClick={answerCheckIn}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </section>
      )}
      {checkInDone && (
        <p className="mt-4 text-xs text-muted-foreground" role="status">
          Obrigado por passar por aqui. Que o dia seja gentil com você.
        </p>
      )}

      <section className="mt-6" aria-labelledby="cozy-arrival">
        <h2 id="cozy-arrival" className="text-lg font-bold text-primary sm:text-xl">
          {greeting ? `${greeting}. ` : ""}Como você está chegando?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Toque no que mais parece com agora. A gente te leva direto, sem precisar pensar muito.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {ARRIVAL_OPTIONS.map((option) => (
            <Link
              key={option.id}
              to={option.to}
              className="interactive surface-card p-4 transition-colors hover:border-primary/45"
            >
              <span className="block text-sm font-bold text-foreground">{option.label}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.hint}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {hasContinue && (
        <section className="mt-6" aria-labelledby="cozy-continue">
          <h2
            id="cozy-continue"
            className="text-sm font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Continuar de onde parou
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lastAudio && (
              <Link
                to="/relaxar"
                search={{ audio: lastAudio.id }}
                className="interactive surface-card flex items-center gap-3 p-4 transition-colors hover:border-primary/45"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Play className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-foreground">
                    {lastAudio.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Último áudio que você ouviu
                  </span>
                </span>
              </Link>
            )}
            {favCount > 0 && (
              <Link
                to="/relaxar"
                className="interactive surface-card flex items-center gap-3 p-4 transition-colors hover:border-primary/45"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-primary">
                  <Heart className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    Seus favoritos
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {favCount} {favCount === 1 ? "áudio guardado" : "áudios guardados"} para voltar
                  </span>
                </span>
              </Link>
            )}
            <Link
              to="/diario"
              className="interactive surface-card flex items-center gap-3 p-4 transition-colors hover:border-primary/45"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-primary">
                <NotebookPen className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">Meu diário</span>
                <span className="block text-xs text-muted-foreground">
                  Escrever um pouco, no seu ritmo
                </span>
              </span>
            </Link>
          </div>
          {keptPhrase && (
            <figure className="mt-3 rounded-2xl border border-border bg-card p-4">
              <blockquote className="text-sm leading-relaxed text-foreground">
                “{keptPhrase}”
              </blockquote>
              <figcaption className="mt-1 text-xs text-muted-foreground">
                Frase que você guardou de uma conversa. Fica só neste aparelho.
              </figcaption>
            </figure>
          )}
        </section>
      )}
    </>
  );
}
