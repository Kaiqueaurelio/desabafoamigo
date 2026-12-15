import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  libraryMediaUrl,
  AUDIO_CATEGORIES,
  PHRASE_CATEGORIES,
  IMAGE_CATEGORIES,
} from "@/lib/library";
import {
  Headphones,
  Quote,
  ImageIcon,
  Play,
  Pause,
  Loader2,
  Volume2,
  VolumeX,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  MoonStar,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Music2,
} from "lucide-react";
import { BreathingButton } from "@/components/BreathingExercise";
import {
  SLEEP_TIMER_OPTIONS,
  saveLastAudio,
  sleepFadeFactor,
  type SleepTimerChoice,
  AUDIO_MOMENTS,
  categoryForMoment,
} from "@/lib/cozy";

export const Route = createFileRoute("/_authenticated/relaxar")({
  validateSearch: (search: Record<string, unknown>): { audio?: string; momento?: string } => ({
    audio: typeof search.audio === "string" ? search.audio : undefined,
    momento: typeof search.momento === "string" ? search.momento : undefined,
  }),
  component: RelaxarPage,
});

type Audio = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  audio_url: string;
  cover_url: string | null;
  duration_seconds: number | null;
};
type Phrase = { id: string; text: string; author: string | null; category: string };
type ImgRow = {
  id: string;
  title: string;
  caption: string | null;
  image_url: string;
  category: string;
};

type Tab = "audios" | "frases" | "imagens";
type Repeat = "off" | "all" | "one";

const FAV_KEY = "desabafo:relaxar:favs";
const VOL_KEY = "desabafa:relaxar:vol";

function RelaxarPage() {
  const { audio: initialAudioId, momento } = Route.useSearch();
  const [tab, setTab] = useState<Tab>("audios");
  const [loading, setLoading] = useState(true);
  const [audios, setAudios] = useState<Audio[]>([]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [images, setImages] = useState<ImgRow[]>([]);
  const [audioCat, setAudioCat] = useState<string>(() => categoryForMoment(momento) ?? "all");
  const [phraseCat, setPhraseCat] = useState<string>("all");
  const [imageCat, setImageCat] = useState<string>("all");
  const [queries, setQueries] = useState<Record<Tab, string>>({
    audios: "",
    frases: "",
    imagens: "",
  });
  const query = queries[tab];
  const setQuery = (value: string) => setQueries((prev) => ({ ...prev, [tab]: value }));

  // player state
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [signedCover, setSignedCover] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() => {
    if (typeof window === "undefined") return 0.8;
    const v = Number(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) && localStorage.getItem(VOL_KEY) !== null
      ? Math.min(1, Math.max(0, v))
      : 0.8;
  });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [favUserId, setFavUserId] = useState<string | null>(null);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [sleepChoice, setSleepChoice] = useState<SleepTimerChoice>(0);
  const [sleepRemaining, setSleepRemaining] = useState<number | null>(null);
  const [fadeFactor, setFadeFactor] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setFavUserId(uid);
      if (!uid) return;
      try {
        const parsed: unknown = JSON.parse(localStorage.getItem(`${FAV_KEY}:${uid}`) ?? "[]");
        setFavs(
          new Set(
            Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [],
          ),
        );
      } catch {
        setFavs(new Set());
      }
    });
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Intenção de tocar: clique numa faixa (ou próxima/anterior) toca direto
  // assim que a URL assinada carregar; abrir por link (?audio=) não toca sozinho.
  const wantPlayRef = useRef(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [a, p, i] = await Promise.all([
        supabase
          .from("library_audios")
          .select("*")
          .eq("published", true)
          .order("sort_order")
          .order("created_at", { ascending: false }),
        supabase
          .from("library_phrases")
          .select("*")
          .eq("published", true)
          .order("created_at", { ascending: false }),
        supabase
          .from("library_images")
          .select("*")
          .eq("published", true)
          .order("sort_order")
          .order("created_at", { ascending: false }),
      ]);
      if (a.error || p.error || i.error)
        setLoadError("Não foi possível carregar parte da biblioteca agora.");
      else setLoadError("");
      const loadedAudios = (a.data ?? []) as Audio[];
      setAudios(loadedAudios);
      if (initialAudioId && loadedAudios.some((audio) => audio.id === initialAudioId)) {
        setCurrentId(initialAudioId);
      }
      setPhrases((p.data ?? []) as Phrase[]);
      setImages((i.data ?? []) as ImgRow[]);
      setLoading(false);
    })();
  }, [initialAudioId, reloadKey]);

  const normalizedQuery = query
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const matchesQuery = (...values: Array<string | null | undefined>) =>
    !normalizedQuery ||
    values.some((value) =>
      (value ?? "")
        .toLocaleLowerCase("pt-BR")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(normalizedQuery),
    );

  const filteredAudios = useMemo(
    () =>
      audios.filter(
        (x) =>
          (audioCat === "all" || x.category === audioCat) &&
          (!onlyFavs || favs.has(x.id)) &&
          matchesQuery(x.title, x.description, x.category),
      ),
    // matchesQuery is derived from normalizedQuery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [audios, audioCat, normalizedQuery, onlyFavs, favs],
  );
  const filteredPhrases = useMemo(
    () =>
      phrases.filter(
        (x) =>
          (phraseCat === "all" || x.category === phraseCat) &&
          matchesQuery(x.text, x.author, x.category),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phrases, phraseCat, normalizedQuery],
  );
  const filteredImages = useMemo(
    () =>
      images.filter(
        (x) =>
          (imageCat === "all" || x.category === imageCat) &&
          matchesQuery(x.title, x.caption, x.category),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [images, imageCat, normalizedQuery],
  );
  const resultCount =
    tab === "audios"
      ? filteredAudios.length
      : tab === "frases"
        ? filteredPhrases.length
        : filteredImages.length;
  const hasActiveFilter =
    query.trim().length > 0 ||
    (tab === "audios" && audioCat !== "all") ||
    (tab === "frases" && phraseCat !== "all") ||
    (tab === "imagens" && imageCat !== "all") ||
    onlyFavs;

  function clearFilters() {
    setQueries((prev) => ({ ...prev, [tab]: "" }));
    setAudioCat("all");
    setPhraseCat("all");
    setImageCat("all");
    setOnlyFavs(false);
  }

  const queue = filteredAudios;
  // Faixa atual por ID: filtrar/buscar não troca o que está tocando.
  const current = currentId ? (audios.find((audio) => audio.id === currentId) ?? null) : null;
  const effectiveDuration = duration > 0 ? duration : (current?.duration_seconds ?? 0);

  // Load signed URLs when track changes
  useEffect(() => {
    if (!current) {
      setSignedUrl(null);
      setSignedCover(null);
      return;
    }
    let cancelled = false;
    setLoadingTrack(true);
    setPlayerError("");
    setProgress(0);
    setDuration(0);
    (async () => {
      try {
        const [u, c] = await Promise.all([
          libraryMediaUrl(current.audio_url),
          libraryMediaUrl(current.cover_url),
        ]);
        if (cancelled) return;
        if (!u)
          setPlayerError(
            "Não foi possível carregar este áudio agora. Tente outra faixa ou volte em instantes.",
          );
        setSignedUrl(u);
        setSignedCover(c);
      } catch {
        if (!cancelled)
          setPlayerError(
            "Não foi possível carregar este áudio agora. Tente outra faixa ou volte em instantes.",
          );
      } finally {
        if (!cancelled) setLoadingTrack(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [current]);

  // Sem autoplay ao abrir por link; mas o clique na faixa toca direto.
  useEffect(() => {
    if (!signedUrl || !audioRef.current) return;
    audioRef.current.src = signedUrl;
    if (wantPlayRef.current) {
      wantPlayRef.current = false;
      audioRef.current.play().catch(() => {
        setPlaying(false);
        setPlayerError("Não foi possível reproduzir este áudio agora.");
      });
    } else {
      setPlaying(false);
    }
  }, [signedUrl]);

  // Volume/muted persistence
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.min(1, Math.max(0, volume * fadeFactor));
      audioRef.current.muted = muted;
    }
    try {
      localStorage.setItem(VOL_KEY, String(volume));
    } catch {
      // Preferences are optional when storage is unavailable.
    }
  }, [volume, muted, fadeFactor]);

  // Favs persistence: somente na chave do usuário atual.
  useEffect(() => {
    if (!favUserId) return;
    try {
      localStorage.setItem(`${FAV_KEY}:${favUserId}`, JSON.stringify(Array.from(favs)));
    } catch {
      // Preferences are optional when storage is unavailable.
    }
  }, [favs, favUserId]);

  const playTrack = useCallback((id: string) => {
    wantPlayRef.current = true;
    setCurrentId(id);
  }, []);

  // Continuar de onde parou: guarda o último áudio deste usuário.
  useEffect(() => {
    if (current && favUserId) saveLastAudio(favUserId, current);
  }, [current, favUserId]);

  const chooseSleepTimer = useCallback((choice: SleepTimerChoice) => {
    setSleepChoice(choice);
    setFadeFactor(1);
    setSleepRemaining(typeof choice === "number" && choice > 0 ? choice * 60 : null);
  }, []);

  // Timer para dormir: conta só enquanto toca, com fade-out no fim.
  useEffect(() => {
    if (sleepChoice === 0) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!playing) return;
      if (sleepChoice === "end") {
        const remaining = effectiveDuration > 0 ? effectiveDuration - progress : null;
        setSleepRemaining(remaining);
        setFadeFactor(sleepFadeFactor(remaining));
        return;
      }
      setSleepRemaining((prev) => {
        if (prev === null) return prev;
        const next = prev - dt;
        setFadeFactor(sleepFadeFactor(next));
        if (next <= 0) {
          audioRef.current?.pause();
          setPlaying(false);
          setSleepChoice(0);
          setFadeFactor(1);
          return null;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [sleepChoice, playing, effectiveDuration, progress]);

  const toggle = useCallback(() => {
    if (!audioRef.current || !signedUrl) return;
    if (playing) audioRef.current.pause();
    else
      audioRef.current.play().catch(() => {
        setPlayerError("Não foi possível reproduzir este áudio agora.");
      });
  }, [playing, signedUrl]);

  const next = useCallback(() => {
    const list = queue.some((audio) => audio.id === currentId) ? queue : audios;
    if (list.length === 0) return;
    const idx = list.findIndex((audio) => audio.id === currentId);
    wantPlayRef.current = true;
    if (shuffle) {
      let n = Math.floor(Math.random() * list.length);
      if (list.length > 1 && n === idx) n = (n + 1) % list.length;
      setCurrentId(list[n].id);
      return;
    }
    const n = idx + 1;
    if (n >= list.length) {
      if (repeat === "all") setCurrentId(list[0].id);
      else {
        wantPlayRef.current = false;
        setPlaying(false);
      }
    } else setCurrentId(list[n].id);
  }, [audios, currentId, queue, shuffle, repeat]);

  const prev = useCallback(() => {
    const list = queue.some((audio) => audio.id === currentId) ? queue : audios;
    if (list.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const idx = list.findIndex((audio) => audio.id === currentId);
    const p = idx - 1;
    wantPlayRef.current = true;
    setCurrentId(list[p < 0 ? list.length - 1 : p].id);
  }, [audios, currentId, queue]);

  function seekTo(pct: number) {
    if (!audioRef.current || !effectiveDuration) return;
    audioRef.current.currentTime = pct * effectiveDuration;
  }

  function toggleFav(id: string) {
    setFavs((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      try {
        if (favUserId)
          localStorage.setItem(`${FAV_KEY}:${favUserId}`, JSON.stringify(Array.from(n)));
      } catch {
        // Favorito continua valendo nesta sessão.
      }
      return n;
    });
  }

  return (
    <div className="mx-auto max-w-5xl p-4 pb-52 sm:p-6 sm:pb-40">
      <header className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-lg bg-brand-soft text-primary">
          <Volume2 className="size-6" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Relaxar um pouco</h1>
          <p className="text-sm text-muted-foreground">
            Player da Central de Apoio: ouvir, ler ou respirar.{" "}
            <Link to="/apoio" className="font-medium text-primary underline underline-offset-2">
              Voltar à Central de Apoio
            </Link>
          </p>
        </div>
      </header>

      <div className="mt-4">
        <BreathingButton />
      </div>

      <section aria-label="Áudios por momento" className="mt-6">
        <h2 className="text-sm font-semibold text-foreground">O que você precisa agora?</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {AUDIO_MOMENTS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={audioCat === m.category}
              onClick={() => {
                setTab("audios");
                setAudioCat(m.category);
              }}
              className={`min-h-11 max-w-full whitespace-normal break-words rounded-full px-4 py-2 text-left text-sm font-medium ${audioCat === m.category ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-muted"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            "audios",
            "frases",
            ...(loading || loadError || images.length > 0 ? ["imagens" as Tab] : []),
          ] as Tab[]
        ).map((t) => {
          const Icon = t === "audios" ? Headphones : t === "frases" ? Quote : ImageIcon;
          return (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
                tab === t
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-muted"
              }`}
            >
              <Icon className="size-4" />
              {t === "audios" ? "Áudios" : t === "frases" ? "Frases" : "Imagens"}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block flex-1">
          <span className="sr-only">Buscar na biblioteca de apoio</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            name="q"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por título, frase ou tema"
            className="input min-h-11 pl-10 pr-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpar busca"
              className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </label>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {resultCount} {resultCount === 1 ? "resultado" : "resultados"}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-pressed={onlyFavs}
        onClick={() => setOnlyFavs((v) => !v)}
        className="mt-3 min-h-11 rounded-full bg-secondary px-4 py-2 text-sm font-medium"
      >
        {onlyFavs ? "Mostrando favoritos" : "Só favoritos"}
      </button>
      {loadError && !loading && (
        <div
          className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
          role="alert"
        >
          <p>{loadError}</p>
          <button
            className="mt-2 font-semibold text-primary underline"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : tab === "audios" ? (
        <section className="mt-6 space-y-4">
          <CategoryPills
            value={audioCat}
            onChange={setAudioCat}
            options={AUDIO_CATEGORIES.filter((c) => audios.some((a) => a.category === c.id))}
          />
          {filteredAudios.length === 0 ? (
            <EmptyBox text="Nenhum áudio encontrado com esses filtros." />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {filteredAudios.map((a, i) => (
                <AudioRow
                  key={a.id}
                  audio={a}
                  index={i}
                  active={current?.id === a.id}
                  playing={playing && current?.id === a.id}
                  loading={loadingTrack && current?.id === a.id}
                  fav={favs.has(a.id)}
                  onPlay={() => (current?.id === a.id ? toggle() : playTrack(a.id))}
                  onFav={() => toggleFav(a.id)}
                />
              ))}
            </ul>
          )}
        </section>
      ) : tab === "frases" ? (
        <section className="mt-6 space-y-4">
          <CategoryPills
            value={phraseCat}
            onChange={setPhraseCat}
            options={PHRASE_CATEGORIES.filter((c) => phrases.some((p) => p.category === c.id))}
          />
          {filteredPhrases.length === 0 ? (
            <EmptyBox text="Nenhuma frase encontrada com esses filtros." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredPhrases.map((p) => (
                <blockquote key={p.id} className="rounded-xl border border-border bg-card p-5">
                  <Quote className="mb-2 size-4 text-primary/60" aria-hidden />
                  <p className="text-sm leading-relaxed text-foreground">{p.text}</p>
                  {p.author && (
                    <cite className="mt-2 block text-xs text-muted-foreground">— {p.author}</cite>
                  )}
                </blockquote>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="mt-6 space-y-4">
          <CategoryPills
            value={imageCat}
            onChange={setImageCat}
            options={IMAGE_CATEGORIES.filter((c) => images.some((i) => i.category === c.id))}
          />
          {filteredImages.length === 0 ? (
            <EmptyBox text="Nenhuma imagem encontrada com esses filtros." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredImages.map((im) => (
                <ImageCard key={im.id} image={im} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Persistent hidden audio element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onDurationChange={(e) =>
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onError={() => {
          setPlaying(false);
          setPlayerError("Este áudio não pôde ser reproduzido. Tente outra faixa.");
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (sleepChoice === "end") {
            setPlaying(false);
            setSleepChoice(0);
            setSleepRemaining(null);
            setFadeFactor(1);
          } else if (repeat === "one" && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else {
            next();
          }
        }}
      />

      {current && (
        <PlayerBar
          track={current}
          coverUrl={signedCover}
          playing={playing}
          loading={loadingTrack}
          progress={progress}
          duration={effectiveDuration}
          error={playerError}
          volume={volume}
          muted={muted}
          shuffle={shuffle}
          repeat={repeat}
          fav={favs.has(current.id)}
          sleepChoice={sleepChoice}
          sleepRemaining={sleepRemaining}
          onSleepChoice={chooseSleepTimer}
          onToggle={toggle}
          onNext={next}
          onPrev={prev}
          onSeek={seekTo}
          onVolume={(v) => {
            setVolume(v);
            if (v > 0) setMuted(false);
          }}
          onMute={() => setMuted((m) => !m)}
          onShuffle={() => setShuffle((s) => !s)}
          onRepeat={() => setRepeat((r) => (r === "off" ? "all" : r === "all" ? "one" : "off"))}
          onFav={() => toggleFav(current.id)}
          onClose={() => {
            wantPlayRef.current = false;
            audioRef.current?.pause();
            setCurrentId(null);
            setPlayerError("");
            chooseSleepTimer(0);
          }}
        />
      )}
    </div>
  );
}

function CategoryPills({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: readonly { id: string; label: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Pill active={value === "all"} onClick={() => onChange("all")}>
        Todos
      </Pill>
      {options.map((o) => (
        <Pill key={o.id} active={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </Pill>
      ))}
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="filter-chip">
      {children}
    </button>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}

function AudioRow({
  audio,
  index,
  active,
  playing,
  loading,
  fav,
  onPlay,
  onFav,
}: {
  audio: Audio;
  index: number;
  active: boolean;
  playing: boolean;
  loading: boolean;
  fav: boolean;
  onPlay: () => void;
  onFav: () => void;
}) {
  const [cover, setCover] = useState<string | null>(null);
  const [probedDuration, setProbedDuration] = useState<number | null>(null);
  useEffect(() => {
    libraryMediaUrl(audio.cover_url).then(setCover);
  }, [audio.cover_url]);
  // Faixas sem duração cadastrada: lê só os metadados do arquivo para exibir.
  useEffect(() => {
    if (audio.duration_seconds) return;
    let cancelled = false;
    let probe: HTMLAudioElement | null = null;
    void libraryMediaUrl(audio.audio_url).then((url) => {
      if (cancelled || !url) return;
      probe = new window.Audio();
      probe.preload = "metadata";
      const el = probe;
      el.onloadedmetadata = () => {
        if (!cancelled && Number.isFinite(el.duration) && el.duration > 0)
          setProbedDuration(el.duration);
      };
      probe.src = url;
    });
    return () => {
      cancelled = true;
      if (probe) {
        probe.removeAttribute("src");
        probe.load();
      }
    };
  }, [audio.audio_url, audio.duration_seconds]);
  const displayDuration = audio.duration_seconds ?? probedDuration;
  const label = AUDIO_CATEGORIES.find((c) => c.id === audio.category)?.label ?? audio.category;
  return (
    <li
      className={`group flex items-center gap-3 px-3 py-2.5 transition ${active ? "bg-brand-soft/60" : "hover:bg-muted/60"}`}
    >
      <button
        onClick={onPlay}
        aria-label={playing ? "Pausar" : `Tocar ${audio.title}`}
        className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-brand-soft text-primary"
      >
        {cover ? (
          <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="text-[11px] font-semibold tabular-nums text-muted-foreground group-hover:hidden">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <span
          className={`absolute inset-0 grid place-items-center bg-black/40 text-white transition ${active || loading ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        >
          {loading ? (
            <Loader2 className="size-5 animate-spin" />
          ) : playing ? (
            <Pause className="size-5" />
          ) : (
            <Play className="size-5" />
          )}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-sm font-semibold ${active ? "text-primary" : "text-foreground"}`}
        >
          {audio.title}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px]">{label}</span>
          {audio.description && <span className="ml-2">{audio.description}</span>}
        </p>
      </div>
      <button
        onClick={onFav}
        aria-label={fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
        aria-pressed={fav}
        className={`grid size-11 shrink-0 place-items-center rounded-full transition ${fav ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
      >
        <Heart className={`size-4 ${fav ? "fill-current" : ""}`} />
      </button>
      <span
        className="w-11 shrink-0 text-right text-xs tabular-nums text-muted-foreground"
        aria-label={displayDuration ? `Duração ${fmt(displayDuration)}` : undefined}
      >
        {displayDuration ? fmt(displayDuration) : "--:--"}
      </span>
    </li>
  );
}

function ImageCard({ image }: { image: ImgRow }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    libraryMediaUrl(image.image_url).then(setUrl);
  }, [image.image_url]);
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="aspect-square bg-brand-soft">
        {url && (
          <img src={url} alt={image.title} loading="lazy" className="size-full object-cover" />
        )}
      </div>
      <figcaption className="p-3">
        <p className="text-sm font-medium text-foreground">{image.title}</p>
        {image.caption && <p className="mt-0.5 text-xs text-muted-foreground">{image.caption}</p>}
      </figcaption>
    </figure>
  );
}

function PlayerBar(props: {
  track: Audio;
  coverUrl: string | null;
  playing: boolean;
  loading: boolean;
  progress: number;
  duration: number;
  error?: string;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: Repeat;
  fav: boolean;
  sleepChoice: SleepTimerChoice;
  sleepRemaining: number | null;
  onSleepChoice: (choice: SleepTimerChoice) => void;
  onToggle: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (pct: number) => void;
  onVolume: (v: number) => void;
  onMute: () => void;
  onShuffle: () => void;
  onRepeat: () => void;
  onFav: () => void;
  onClose: () => void;
}) {
  const {
    track,
    coverUrl,
    playing,
    loading,
    progress,
    duration,
    error,
    volume,
    muted,
    shuffle,
    repeat,
    fav,
    sleepChoice,
    sleepRemaining,
    onSleepChoice,
    onToggle,
    onNext,
    onPrev,
    onSeek,
    onVolume,
    onMute,
    onShuffle,
    onRepeat,
    onFav,
    onClose,
  } = props;

  const [expanded, setExpanded] = useState(false);
  const pct = duration ? Math.min(1, progress / duration) : 0;
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;

  return (
    <div className="fixed inset-x-0 bottom-14 z-30 max-w-full border-t border-border bg-card pb-[env(safe-area-inset-bottom,0px)] md:bottom-0 md:left-[var(--app-sidebar-width,16rem)] md:w-[calc(100%-var(--app-sidebar-width,16rem))]">
      {error && (
        <p role="alert" className="px-4 pt-2 text-center text-xs font-medium text-destructive">
          {error}
        </p>
      )}
      {/* progress bar */}
      <SeekBar pct={pct} onSeek={onSeek} />

      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-3 py-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-4 sm:px-4 sm:py-3">
        {/* left: track info */}
        <div className="flex w-full min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Abrir player em tela cheia"
            className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-brand-soft"
          >
            {coverUrl ? (
              <img src={coverUrl} alt="" className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="grid size-full place-items-center text-primary">
                <Music2 className="size-5" />
              </span>
            )}
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{track.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {AUDIO_CATEGORIES.find((c) => c.id === track.category)?.label ?? track.category}
            </p>
          </div>
          <button
            onClick={onFav}
            aria-label={fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            aria-pressed={fav}
            className={`ml-1 hidden size-11 shrink-0 place-items-center rounded-full transition sm:grid ${fav ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Heart className={`size-4 ${fav ? "fill-current" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar player"
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground sm:hidden"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* center: controls */}
        <div className="flex w-full items-center justify-center gap-1 sm:w-auto sm:gap-2">
          <span className="mr-1 text-xs tabular-nums text-muted-foreground sm:hidden">
            {fmt(progress)} / {fmt(duration)}
          </span>
          <span className="hidden sm:contents">
            <IconBtn onClick={onShuffle} active={shuffle} label="Aleatório">
              <Shuffle className="size-4" />
            </IconBtn>
          </span>
          <span className="hidden sm:contents">
            <IconBtn onClick={onPrev} label="Anterior">
              <SkipBack className="size-5" />
            </IconBtn>
          </span>
          <button
            onClick={onToggle}
            aria-label={playing ? "Pausar" : "Tocar"}
            className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:opacity-90"
          >
            {loading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : playing ? (
              <Pause className="size-5" />
            ) : (
              <Play className="size-5 translate-x-[1px]" />
            )}
          </button>
          <IconBtn onClick={onNext} label="Próximo">
            <SkipForward className="size-5" />
          </IconBtn>
          <span className="hidden sm:contents">
            <IconBtn onClick={onRepeat} active={repeat !== "off"} label="Repetir">
              <RepeatIcon className="size-4" />
            </IconBtn>
          </span>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Expandir player"
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground sm:hidden"
          >
            <ChevronUp className="size-5" />
          </button>
        </div>

        {/* right: time + volume */}
        <div className="hidden items-center justify-end gap-3 sm:flex">
          <span className="hidden text-[11px] tabular-nums text-muted-foreground sm:block">
            {fmt(progress)} / {fmt(duration)}
          </span>
          <div className="hidden items-center gap-2 lg:flex">
            <IconBtn onClick={onMute} label={muted ? "Ativar som" : "Silenciar"}>
              {muted || volume === 0 ? (
                <VolumeX className="size-4" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </IconBtn>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => onVolume(Number(e.target.value))}
              aria-label="Volume"
              className="volume-slider h-1 w-24 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
            />
          </div>
          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <MoonStar className="size-4" aria-hidden />
            <span className="sr-only">Timer para dormir</span>
            <select
              aria-label="Timer para dormir"
              value={String(sleepChoice)}
              onChange={(e) =>
                onSleepChoice(
                  e.target.value === "end" ? "end" : (Number(e.target.value) as SleepTimerChoice),
                )
              }
              className="rounded-full border border-border bg-background px-2 py-1 text-[11px] text-foreground"
            >
              {SLEEP_TIMER_OPTIONS.map((option) => (
                <option key={String(option.value)} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
            {sleepChoice !== 0 && sleepRemaining !== null && (
              <span aria-live="polite" className="hidden tabular-nums md:inline">
                pausa em {fmt(Math.max(0, Math.ceil(sleepRemaining)))}
              </span>
            )}
          </label>
          <button
            onClick={onClose}
            aria-label="Fechar player"
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>
      {expanded && <FullPlayer {...props} pct={pct} onMinimize={() => setExpanded(false)} />}
    </div>
  );
}

function FullPlayer(
  props: Parameters<typeof PlayerBar>[0] & { pct: number; onMinimize: () => void },
) {
  const {
    track,
    coverUrl,
    playing,
    loading,
    progress,
    duration,
    pct,
    shuffle,
    repeat,
    fav,
    sleepChoice,
    sleepRemaining,
    onSleepChoice,
    onToggle,
    onNext,
    onPrev,
    onSeek,
    onShuffle,
    onRepeat,
    onFav,
    onMinimize,
  } = props;
  const RepeatIcon = repeat === "one" ? Repeat1 : Repeat;
  const category = AUDIO_CATEGORIES.find((c) => c.id === track.category)?.label ?? track.category;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player: ${track.title}`}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
    >
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimizar player"
            className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronDown className="size-6" />
          </button>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Relaxar · {category}
          </p>
          <span className="size-11" aria-hidden />
        </div>
        <div className="relative mx-auto mt-6 aspect-square w-full max-w-sm shrink-0 overflow-hidden rounded-2xl bg-brand-soft shadow-calm">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-primary">
              <Music2 className="size-20" />
            </span>
          )}
        </div>
        <div className="mt-6 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-bold text-foreground">{track.title}</h2>
            <p className="truncate text-sm text-muted-foreground">Ella Ribeiro · {category}</p>
          </div>
          <button
            type="button"
            onClick={onFav}
            aria-label={fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            aria-pressed={fav}
            className={`grid size-11 shrink-0 place-items-center rounded-full ${fav ? "text-primary" : "text-muted-foreground"}`}
          >
            <Heart className={`size-6 ${fav ? "fill-current" : ""}`} />
          </button>
        </div>
        <div className="mt-4">
          <SeekBar pct={pct} onSeek={onSeek} />
          <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
            <span>{fmt(progress)}</span>
            <span>{fmt(duration)}</span>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <IconBtn onClick={onShuffle} active={shuffle} label="Aleatório">
            <Shuffle className="size-5" />
          </IconBtn>
          <IconBtn onClick={onPrev} label="Anterior">
            <SkipBack className="size-8" />
          </IconBtn>
          <button
            type="button"
            onClick={onToggle}
            aria-label={playing ? "Pausar" : "Tocar"}
            className="grid size-16 place-items-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90"
          >
            {loading ? (
              <Loader2 className="size-7 animate-spin" />
            ) : playing ? (
              <Pause className="size-7" />
            ) : (
              <Play className="size-7 translate-x-[2px]" />
            )}
          </button>
          <IconBtn onClick={onNext} label="Próximo">
            <SkipForward className="size-8" />
          </IconBtn>
          <IconBtn onClick={onRepeat} active={repeat !== "off"} label="Repetir">
            <RepeatIcon className="size-5" />
          </IconBtn>
        </div>
        <label className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <MoonStar className="size-5" aria-hidden /> Timer para dormir
          <select
            aria-label="Timer para dormir"
            value={String(sleepChoice)}
            onChange={(e) =>
              onSleepChoice(
                e.target.value === "end" ? "end" : (Number(e.target.value) as SleepTimerChoice),
              )
            }
            className="min-h-11 rounded-full border border-border bg-card px-3 py-2 text-sm text-foreground"
          >
            {SLEEP_TIMER_OPTIONS.map((option) => (
              <option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>
          {sleepChoice !== 0 && sleepRemaining !== null && (
            <span aria-live="polite" className="tabular-nums">
              pausa em {fmt(Math.max(0, Math.ceil(sleepRemaining)))}
            </span>
          )}
        </label>
      </div>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  label,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  label: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition hover:text-foreground ${
        active ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function SeekBar({ pct, onSeek }: { pct: number; onSeek: (pct: number) => void }) {
  const value = Math.round(Math.min(1, Math.max(0, pct)) * 100);
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={1}
      value={value}
      onChange={(e) => onSeek(Number(e.target.value) / 100)}
      aria-label="Progresso do áudio"
      aria-valuetext={`${value}%`}
      className="h-11 w-full cursor-pointer accent-primary"
    />
  );
}

function fmt(s: number) {
  if (!Number.isFinite(s) || s <= 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
