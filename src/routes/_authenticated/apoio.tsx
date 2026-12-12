import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { audioCategoryLabel, libraryMediaUrl } from "@/lib/library";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { BreathingButton } from "@/components/BreathingExercise";
import {
  BookOpen,
  Wind,
  HeartPulse,
  Sun,
  Users,
  PhoneCall,
  Headphones,
  Quote,
  ImageIcon,
  ArrowRight,
  Play,
  ChevronRight,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/apoio")({
  component: Apoio,
});

type Audio = {
  id: string;
  title: string;
  category: string;
  audio_url: string;
  cover_url: string | null;
};
type Phrase = { id: string; text: string; author: string | null; category: string };
type ImgRow = { id: string; title: string; caption: string | null; image_url: string };

const TIPS = [
  {
    icon: Wind,
    title: "Respiração 4-7-8",
    body: "Inspire 4s, segure 7s, solte 8s. Repita 4 ciclos.",
  },
  {
    icon: HeartPulse,
    title: "Aterramento 5-4-3-2-1",
    body: "5 coisas que vê, 4 que toca, 3 que ouve, 2 que cheira, 1 que sente.",
  },
  {
    icon: Sun,
    title: "Autocuidado rápido",
    body: "Água, ar fresco e 10 min de movimento. Corpo cuidado, mente leve.",
  },
  {
    icon: Users,
    title: "Rede de apoio",
    body: "Ligue ou mande mensagem para alguém de confiança e conte como você está.",
  },
];

const CONTACTS = [
  { name: "CVV — Valorização da Vida", phone: "188", desc: "24h, gratuito e sigiloso." },
  { name: "SAMU", phone: "192", desc: "Emergências médicas." },
  { name: "Polícia Militar", phone: "190", desc: "Emergências gerais." },
  { name: "Bombeiros", phone: "193", desc: "Resgate, salvamento e incêndios." },
  { name: "Disque 100", phone: "100", desc: "Direitos humanos e violência." },
];

type BlockTone = "sky" | "blue" | "amber" | "emerald" | "rose";
const BLOCKS: {
  id: string;
  label: string;
  icon: typeof Wind;
  desc: string;
  tone: BlockTone;
}[] = [
  {
    id: "tecnicas",
    label: "Respiração",
    icon: Wind,
    desc: "Exercícios de 1 a 10 minutos",
    tone: "sky",
  },
  {
    id: "audios",
    label: "Áudios",
    icon: Headphones,
    desc: "Áudios para ouvir agora",
    tone: "blue",
  },
  { id: "frases", label: "Frases", icon: Quote, desc: "Frases curtas para reler", tone: "amber" },
  {
    id: "imagens",
    label: "Imagens",
    icon: ImageIcon,
    desc: "Imagens da biblioteca",
    tone: "emerald",
  },
  {
    id: "emergencia",
    label: "Emergência",
    icon: PhoneCall,
    desc: "CVV 188 e outros telefones",
    tone: "rose",
  },
];

const TONE_ICON: Record<BlockTone, string> = {
  sky: "bg-brand-soft text-primary",
  blue: "bg-brand-soft text-primary",
  amber: "bg-brand-soft text-primary",
  emerald: "bg-brand-soft text-primary",
  rose: "bg-brand-soft text-primary",
};

function Apoio() {
  const [tab, setTab] = useState<string>("tecnicas");
  const [audios, setAudios] = useState<Audio[]>([]);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [images, setImages] = useState<ImgRow[]>([]);
  const [imgUrls, setImgUrls] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    (async () => {
      const [a, p, i] = await Promise.all([
        supabase
          .from("library_audios")
          .select("id,title,category,audio_url,cover_url")
          .eq("published", true)
          .order("sort_order")
          .order("created_at", { ascending: false }),
        supabase
          .from("library_phrases")
          .select("id,text,author,category")
          .eq("published", true)
          .limit(8),
        supabase
          .from("library_images")
          .select("id,title,caption,image_url")
          .eq("published", true)
          .limit(6),
      ]);
      if (a.error || p.error || i.error)
        setLoadError("Não foi possível carregar parte da biblioteca agora.");
      else setLoadError("");
      setAudios((a.data ?? []) as Audio[]);
      setPhrases((p.data ?? []) as Phrase[]);
      setImages((i.data ?? []) as ImgRow[]);
      const urls: Record<string, string> = {};
      await Promise.all(
        (i.data ?? []).map(async (row: ImgRow) => {
          const u = await libraryMediaUrl(row.image_url);
          if (u) urls[row.id] = u;
        }),
      );
      setImgUrls(urls);
      setLoaded(true);
    })();
  }, [reloadKey]);

  const visibleBlocks = BLOCKS.filter((block) => {
    if (!loaded || loadError) return true;
    if (block.id === "audios") return audios.length > 0;
    if (block.id === "frases") return phrases.length > 0;
    if (block.id === "imagens") return images.length > 0;
    return true;
  });

  return (
    <div className="relative min-h-full w-full max-w-full overflow-x-clip bg-background">
      <div className="relative mx-auto w-full max-w-5xl overflow-x-clip px-4 py-6 sm:px-6 sm:py-12">
        {/* Hero — compacto em mobile */}
        <header className="flex items-start gap-3 sm:gap-4">
          <div className="shrink-0 rounded-xl border border-border bg-brand-soft p-2.5 sm:p-3">
            <BookOpen className="size-6 text-primary sm:size-7" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
              Central de Apoio
            </h1>
            <p className="mt-1 text-sm text-muted-foreground sm:text-lg">
              Comece pelo que ajuda agora: respirar, ouvir, ler ou pedir ajuda urgente.
            </p>
          </div>
        </header>

        {loadError && (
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
        <Tabs
          value={tab}
          onValueChange={setTab}
          className="mt-6 w-full max-w-full overflow-x-clip sm:mt-10"
        >
          {/* Grade fixa para não gerar rolagem lateral no celular. */}
          <div className="grid w-full max-w-full grid-cols-2 gap-2 pb-2 sm:grid-cols-3 sm:gap-4 sm:pb-0 md:grid-cols-5">
            {visibleBlocks.map((b) => {
              const active = tab === b.id;
              const base =
                "group relative flex min-w-0 flex-col items-start rounded-xl border p-3.5 text-left transition-colors duration-200 sm:p-5";
              const inactive = "border-border bg-card hover:border-primary/35";
              const activeCls = "border-primary bg-brand-soft";
              return (
                <button
                  key={b.id}
                  onClick={() => setTab(b.id)}
                  aria-pressed={active}
                  className={`${base} ${active ? activeCls : inactive}`}
                >
                  <span
                    className={`mb-2.5 grid size-9 place-items-center rounded-xl sm:mb-4 sm:size-10 ${
                      active ? "bg-primary text-primary-foreground" : TONE_ICON[b.tone]
                    }`}
                  >
                    <b.icon className="size-4 sm:size-5" />
                  </span>
                  <span className="text-sm font-semibold text-foreground sm:text-base">
                    {b.label}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground sm:mt-1 sm:text-xs">
                    {b.desc}
                  </span>
                </button>
              );
            })}
          </div>

          {/* TÉCNICAS */}
          <TabsContent value="tecnicas" className="mt-6 focus-visible:ring-0 sm:mt-10">
            <Link
              to="/respirar"
              className="group block surface-card p-4 transition-colors hover:border-primary/40 sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-primary sm:size-12">
                    <Wind className="size-5 sm:size-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-foreground sm:text-lg">
                      Respiração guiada
                    </p>
                    <p className="text-xs text-muted-foreground sm:text-sm">
                      Sessões de 1, 5 ou 10 minutos com círculo que respira junto.
                    </p>
                  </div>
                </div>
                <span className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition group-hover:opacity-90 sm:w-auto">
                  <Play className="size-4" /> Começar agora
                </span>
              </div>
            </Link>
            <div className="mt-4 rounded-xl border border-border bg-card p-4  sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Só uma pausa rápida?</p>
                  <p className="text-xs text-muted-foreground">
                    Abre um mini-exercício 4-7-8 sem sair da tela.
                  </p>
                </div>
                <BreathingButton />
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4">
              {TIPS.map((t) => (
                <article
                  key={t.title}
                  className="rounded-xl border border-border bg-card p-4 transition hover:border-primary/35  sm:p-6"
                >
                  <div className="mb-3 grid size-10 place-items-center rounded-xl bg-brand-soft text-primary sm:mb-4 sm:size-11">
                    <t.icon className="size-5" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{t.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t.body}</p>
                </article>
              ))}
            </div>
          </TabsContent>

          {/* ÁUDIOS */}
          <TabsContent value="audios" className="mt-6 focus-visible:ring-0 sm:mt-10">
            <SectionHeader title="Áudios para relaxar" to="/relaxar" cta="Abrir player completo" />
            {audios.length === 0 ? (
              <EmptyMsg text="Nenhum áudio disponível no momento." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                {audios.map((a) => (
                  <Link
                    key={a.id}
                    to="/relaxar"
                    search={{ audio: a.id }}
                    className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-all hover:border-primary/35 sm:gap-4 sm:p-4"
                  >
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground sm:size-12">
                      <Play className="ml-0.5 size-5 fill-current" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-medium text-foreground sm:text-base">
                        {a.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {audioCategoryLabel(a.category)}
                      </p>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
                  </Link>
                ))}
              </div>
            )}
          </TabsContent>

          {/* FRASES */}
          <TabsContent value="frases" className="mt-6 focus-visible:ring-0 sm:mt-10">
            <SectionHeader title="Frases de acolhimento" />
            {phrases.length === 0 ? (
              <EmptyMsg text="Nenhuma frase disponível no momento." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                {phrases.map((p) => (
                  <blockquote
                    key={p.id}
                    className="rounded-xl border border-border bg-card p-4  sm:p-6"
                  >
                    <Quote className="mb-2 size-5 text-primary/70 sm:mb-3 sm:size-6" />
                    <p className="text-sm leading-relaxed text-foreground sm:text-base">
                      "{p.text}"
                    </p>
                    {p.author && (
                      <footer className="mt-2 text-xs text-muted-foreground sm:mt-3">
                        — {p.author}
                      </footer>
                    )}
                  </blockquote>
                ))}
              </div>
            )}
          </TabsContent>

          {/* IMAGENS */}
          <TabsContent value="imagens" className="mt-6 focus-visible:ring-0 sm:mt-10">
            <SectionHeader title="Imagens para se acalmar" />
            {images.length === 0 ? (
              <EmptyMsg text="Nenhuma imagem disponível no momento." />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                {images.map((im) => (
                  <figure
                    key={im.id}
                    className="overflow-hidden rounded-xl border border-border bg-card transition hover:border-primary/35"
                  >
                    {imgUrls[im.id] ? (
                      <img
                        src={imgUrls[im.id]}
                        alt={im.title}
                        loading="lazy"
                        className="aspect-square w-full object-cover"
                      />
                    ) : (
                      <div className="aspect-square w-full animate-pulse bg-muted" />
                    )}
                    <figcaption className="p-2.5 sm:p-3">
                      <p className="truncate text-sm font-medium text-foreground">{im.title}</p>
                      {im.caption && (
                        <p className="truncate text-xs text-muted-foreground">{im.caption}</p>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </TabsContent>

          {/* EMERGÊNCIA — botão de ligar full-width em mobile */}
          <TabsContent value="emergencia" className="mt-6 focus-visible:ring-0 sm:mt-10">
            <SectionHeader title="Se você precisa de ajuda urgente" />
            <div className="space-y-3">
              {CONTACTS.map((c) => (
                <div
                  key={c.name}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.desc}</p>
                  </div>
                  <a
                    href={`tel:${c.phone}`}
                    aria-label={`Ligar para ${c.name} no número ${c.phone}`}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.99] sm:w-auto"
                  >
                    <PhoneCall className="size-4" /> Ligar {c.phone}
                  </a>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        <p className="mt-8 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground sm:mt-12">
          Os conteúdos desta página são informativos e não substituem atendimento profissional de
          saúde.
        </p>
      </div>
    </div>
  );
}

function SectionHeader({ title, to, cta }: { title: string; to?: "/relaxar"; cta?: string }) {
  return (
    <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <h2 className="min-w-0 text-lg font-semibold text-foreground sm:text-xl">{title}</h2>
      {to && cta && (
        <Link
          to={to}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary transition-colors hover:underline"
        >
          {cta} <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}

function EmptyMsg({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}
