import { useCallback, useEffect, useRef, useState } from "react";
import { Waves, CloudRain, Wind as WindIcon, Music4, Volume2, VolumeX } from "lucide-react";

type AmbientKey = "waves" | "rain" | "forest";

type Track = {
  key: AmbientKey;
  label: string;
  Icon: typeof Waves;
  color: string;
};

const TRACKS: Track[] = [
  { key: "waves", label: "Ondas do mar", Icon: Waves, color: "text-primary" },
  { key: "rain", label: "Chuva leve", Icon: CloudRain, color: "text-cyan-300" },
  { key: "forest", label: "Vento e mata", Icon: WindIcon, color: "text-emerald-300" },
];

// Cria um buffer de ruído (branco) reutilizável
function createNoiseBuffer(ctx: AudioContext, seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

type Node = {
  master: GainNode;
  stop: () => void;
};

function buildWaves(ctx: AudioContext, noise: AudioBuffer): Node {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 500;
  lp.Q.value = 0.6;
  // LFO simulando vai-e-vem das ondas
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.12;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 300;
  lfo.connect(lfoGain).connect(lp.frequency);
  const master = ctx.createGain();
  master.gain.value = 0;
  src.connect(lp).connect(master);
  src.start();
  lfo.start();
  return {
    master,
    stop: () => {
      try {
        src.stop();
        lfo.stop();
      } catch {
        // Audio nodes can already be stopped during cleanup.
      }
    },
  };
}

function buildRain(ctx: AudioContext, noise: AudioBuffer): Node {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1200;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 6000;
  const master = ctx.createGain();
  master.gain.value = 0;
  src.connect(hp).connect(lp).connect(master);
  src.start();
  return {
    master,
    stop: () => {
      try {
        src.stop();
      } catch {
        // Audio nodes can already be stopped during cleanup.
      }
    },
  };
}

function buildForest(ctx: AudioContext, noise: AudioBuffer): Node {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 350;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.06;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(lp.frequency);
  const master = ctx.createGain();
  master.gain.value = 0;
  src.connect(lp).connect(master);
  src.start();
  lfo.start();
  return {
    master,
    stop: () => {
      try {
        src.stop();
        lfo.stop();
      } catch {
        // Audio nodes can already be stopped during cleanup.
      }
    },
  };
}

export function AmbientSounds() {
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<Partial<Record<AmbientKey, Node>>>({});
  const [volumes, setVolumes] = useState<Record<AmbientKey, number>>({
    waves: 0,
    rain: 0,
    forest: 0,
  });
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const mutedRef = useRef(false);
  const announceTickRef = useRef(0);

  useEffect(
    () => () => {
      // cleanup on unmount
      Object.values(nodesRef.current).forEach((n) => n?.stop());
      ctxRef.current?.close().catch(() => {
        // The audio context may already be closed.
      });
    },
    [],
  );

  async function ensureCtx() {
    if (ctxRef.current) {
      if (ctxRef.current.state === "suspended") await ctxRef.current.resume();
      return ctxRef.current;
    }
    const AudioContextCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) throw new Error("AudioContext indisponível neste navegador.");
    const ctx = new AudioContextCtor();
    ctxRef.current = ctx;
    const noise = createNoiseBuffer(ctx, 3);
    nodesRef.current.waves = buildWaves(ctx, noise);
    nodesRef.current.rain = buildRain(ctx, noise);
    nodesRef.current.forest = buildForest(ctx, noise);
    Object.values(nodesRef.current).forEach((n) => n?.master.connect(ctx.destination));
    setReady(true);
    return ctx;
  }

  function applyGain(key: AmbientKey, value: number, isMuted: boolean) {
    const ctx = ctxRef.current;
    const node = nodesRef.current[key];
    if (!ctx || !node) return;
    const target = isMuted ? 0 : (value / 100) * 0.18;
    node.master.gain.cancelScheduledValues(ctx.currentTime);
    node.master.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.15);
  }

  async function handleChange(key: AmbientKey, value: number) {
    setVolumes((v) => ({ ...v, [key]: value }));
    try {
      await ensureCtx();
      applyGain(key, value, mutedRef.current);
    } catch {
      setAnnouncement("Sons ambientais indisponíveis neste navegador.");
    }
  }

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      // apply to all tracks with current volumes
      (Object.keys(nodesRef.current) as AmbientKey[]).forEach((k) => {
        applyGain(k, volumes[k], next);
      });
      // Anúncio para leitores de tela — mensagem descritiva com contexto e como reverter.
      // Prefixo com espaço não-quebrável zero-width alterna a cada disparo para forçar
      // re-anúncio mesmo quando o texto lógico coincide, sem deslocar o foco do usuário.
      const marker = announceTickRef.current++ % 2 === 0 ? "" : "\u200B";
      setAnnouncement(
        next
          ? `${marker}Sons ambientais silenciados. Pressione M novamente para retomar.`
          : `${marker}Sons ambientais retomados. Pressione M para silenciar.`,
      );
      return next;
    });
  }, [volumes]);

  // Atalho de teclado: M para alternar mute — preserva o foco onde o usuário está
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "m" && e.key !== "M") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Não roubar o foco: guardamos o elemento ativo e restauramos após o toggle
      // caso alguma re-renderização o desloque.
      const previouslyFocused = document.activeElement as HTMLElement | null;
      e.preventDefault();
      toggleMute();
      // Restauração defensiva de foco no próximo frame, sem interromper navegação
      requestAnimationFrame(() => {
        if (
          previouslyFocused &&
          document.activeElement !== previouslyFocused &&
          document.contains(previouslyFocused)
        ) {
          try {
            previouslyFocused.focus({ preventScroll: true });
          } catch {
            // Some browsers do not allow restoring focus after a context change.
          }
        }
      });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleMute]);

  const anyVolume = Object.values(volumes).some((value) => value > 0);

  return (
    <section aria-label="Sons ambientais" className="rounded-2xl border border-border bg-card p-4">
      {/* Região aria-live para anunciar pausa/retomada aos leitores de tela */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
      <div className="mb-3 flex items-center gap-2">
        <Music4 className="size-4 text-primary" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
          Sons ambientais
        </h2>
        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={
            muted
              ? "Sons ambientais silenciados. Pressione para ativar (atalho: M)"
              : "Ativar silenciamento — sons ambientais ativos no momento (atalho: M)"
          }
          title={muted ? "Ativar som (M)" : "Silenciar (M)"}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            muted
              ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15 aria-pressed:shadow-[0_0_0_1px_rgba(244,63,94,0.35)_inset]"
              : "border-border bg-card text-foreground hover:bg-muted"
          }`}
        >
          {muted ? (
            <VolumeX className="size-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="size-3.5" aria-hidden="true" />
          )}
          <span aria-hidden="true">{muted ? "Mudo" : anyVolume ? "Som" : "Sem som"}</span>
          <span className="sr-only">
            {muted
              ? "Sons ambientais silenciados"
              : anyVolume
                ? "Sons ambientais ativos"
                : "Nenhum som ambiental selecionado"}
          </span>
          <kbd
            className="ml-1 hidden rounded bg-muted px-1 text-[9px] tracking-widest text-muted-foreground sm:inline"
            aria-hidden="true"
          >
            M
          </kbd>
        </button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        Combine e ajuste o volume de cada som. Pressione{" "}
        <kbd className="rounded bg-muted px-1 text-[10px]">M</kbd> para pausar tudo
        instantaneamente.
      </p>
      <div className={`space-y-3 transition-opacity ${muted ? "opacity-60" : ""}`}>
        {TRACKS.map(({ key, label, Icon, color }) => (
          <div key={key} className="flex items-center gap-3">
            <div className={`grid size-8 shrink-0 place-items-center rounded-lg bg-muted ${color}`}>
              <Icon className="size-4" />
            </div>
            <label className="flex-1 min-w-0">
              <div className="mb-1 flex items-center justify-between text-[11px] text-foreground">
                <span>
                  {label}
                  {muted && volumes[key] > 0 ? " · silenciado" : ""}
                </span>
                <span className="tabular-nums text-muted-foreground">{volumes[key]}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumes[key]}
                onChange={(e) => handleChange(key, Number(e.target.value))}
                aria-label={`Volume — ${label}`}
                className="w-full accent-primary"
              />
            </label>
          </div>
        ))}
      </div>
      {!ready && (
        <p className="mt-3 text-[10px] text-muted-foreground">
          Toque no controle para começar a ouvir.
        </p>
      )}
    </section>
  );
}
