import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { MotionStagger, MotionItem, useSmoothAnchors } from "@/components/LandingMotion";
import {
  MessageSquareText,
  CalendarClock,
  HeartHandshake,
  Shield,
  Ear,
  Users,
  ArrowRight,
  Lock,
  Clock,
  Mic,
  ChevronDown,
  Plus,
  ChevronRight,
  BookOpen,
  Wind,
  Compass,
  Menu,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Desabafo Amigo — sua voz merece ser ouvida" },
      {
        name: "description",
        content:
          "Um espaço confiável para conversar por mensagem com voluntários aprovados pela equipe. Seu apelido é gerado pelo app — sua identidade fica protegida.",
      },
      { property: "og:title", content: "Desabafo Amigo — sua voz merece ser ouvida" },
      {
        property: "og:description",
        content:
          "Um espaço confiável para conversar por mensagem com voluntários aprovados pela equipe. Seu apelido é gerado pelo app — sua identidade fica protegida.",
      },
    ],
  }),
  component: Landing,
});

/** Subtle reveal-on-scroll hook — respects prefers-reduced-motion. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, visible };
}

function Reveal({
  children,
  delay = 0,
  className = "",
  as: Tag = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "span" | "h2" | "p";
}) {
  const { ref, visible } = useReveal<HTMLElement>();
  return (
    <Tag
      ref={ref as React.Ref<never>}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
      } ${className}`}
    >
      {children}
    </Tag>
  );
}

function Landing() {
  useSmoothAnchors();
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background text-base leading-relaxed">
      <div className="relative z-10">
        <Header />
        <main id="conteudo" tabIndex={-1}>
          <Hero />
          <WaysToTalk />
          <section aria-label="Ajuda urgente" className="border-y border-border bg-card">
            <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-muted-foreground">
                <strong className="text-foreground">Precisa de ajuda urgente?</strong> O app não
                substitui atendimento de emergência.
              </p>
              <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold text-primary">
                <a
                  href="tel:188"
                  className="inline-flex min-h-11 items-center rounded-md px-1 hover:underline"
                >
                  CVV 188
                </a>
                <a
                  href="tel:192"
                  className="inline-flex min-h-11 items-center rounded-md px-1 hover:underline"
                >
                  SAMU 192
                </a>
                <a
                  href="tel:190"
                  className="inline-flex min-h-11 items-center rounded-md px-1 hover:underline"
                >
                  Polícia 190
                </a>
                <a
                  href="tel:193"
                  className="inline-flex min-h-11 items-center rounded-md px-1 hover:underline"
                >
                  Bombeiros 193
                </a>
              </p>
            </div>
          </section>
          <Origin />
          <Mission />
          <Journey />
          <FAQ />
          <HowTo />
        </main>
        <Footer />
      </div>
    </div>
  );
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setLoggedIn(Boolean(data.session)));
  }, []);
  const links = [
    { href: "#origem", label: "Nossa história" },
    { href: "#missao", label: "Como ajudamos" },
    { href: "#como-funciona", label: "Como funciona" },
    { href: "#faq", label: "Dúvidas" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Link
          to="/"
          aria-label="Desabafo Amigo — página inicial"
          className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo responsive priority decorative className="h-10 w-10 shrink-0 sm:h-12 sm:w-12" />
          <span className="truncate text-sm font-bold text-primary sm:text-base">
            Desabafo Amigo
          </span>
        </Link>
        <nav
          aria-label="Navegação principal"
          className="hidden items-center gap-5 text-sm text-foreground/80 lg:flex"
        >
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-md transition-colors hover:text-primary"
            >
              {item.label}
            </a>
          ))}
          <Link to="/pro/cadastro" className="rounded-md transition-colors hover:text-primary">
            Ser voluntário(a)
          </Link>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={loggedIn ? "/inicio" : "/auth"}
            className="btn-primary !min-h-10 !px-3 !py-2 text-xs sm:!px-4 sm:text-sm"
          >
            {loggedIn ? "Meu espaço" : "Entrar"}
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            className="interactive grid size-11 place-items-center rounded-xl border border-border bg-card text-primary lg:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          id="landing-mobile-menu"
          aria-label="Navegação móvel"
          className="border-t border-border bg-card px-4 py-3 lg:hidden"
        >
          <div className="mx-auto grid max-w-6xl gap-1">
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-brand-soft"
              >
                {item.label}
              </a>
            ))}
            <Link
              to="/pro/cadastro"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-brand-soft"
            >
              Quero ser voluntário(a)
            </Link>
            <Link
              to="/auth"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Já tenho uma conta
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

function Hero() {
  return (
    <section className="relative isolate border-b border-border/70">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:gap-12 sm:px-6 sm:py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
        <div className="flex flex-col justify-center">
          <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-primary sm:text-5xl md:text-6xl">
            Desabafe por mensagem, com apelido, sem precisar se identificar.
          </h1>
          <p className="animate-fade-in-up mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
            Converse com a Ella Ribeiro, uma inteligência artificial de apoio, peça para falar com
            um voluntário aprovado pela equipe ou use o diário e as ferramentas de calma.
          </p>
          <div className="animate-fade-in-up mt-8 flex flex-wrap gap-3">
            <Link
              to="/auth"
              search={{ guest: true, next: "/ia" }}
              className="btn-primary inline-flex items-center gap-2"
            >
              <MessageSquareText className="size-5" />
              Conversar agora como convidado
              <ArrowRight className="size-4" />
            </Link>
            <a
              href="#origem"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-sm font-medium text-primary transition-colors hover:bg-muted"
            >
              Nossa história
            </a>
          </div>

          <MotionStagger className="mt-10 grid max-w-md grid-cols-3 gap-4 text-center">
            {[
              { k: "No seu tempo", v: "Sem pressão" },
              { k: "Acolhimento", v: "Com respeito" },
              { k: "Sem custo", v: "Para usar" },
            ].map((s) => (
              <MotionItem key={s.v} className="border-l border-border px-3 py-1 text-left">
                <p className="text-sm font-semibold text-foreground">{s.k}</p>
                <p className="text-xs text-muted-foreground">{s.v}</p>
              </MotionItem>
            ))}
          </MotionStagger>
        </div>

        <div className="animate-fade-in-up" style={{ animationDelay: "120ms" }}>
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <img
              src={ellaAvatarUrl}
              alt="Ella Ribeiro"
              width={80}
              height={80}
              fetchPriority="high"
              decoding="async"
              className={`size-20 ${ellaAvatarClassName} ring-4 ring-brand-soft`}
            />
            <h2 className="mt-5 text-2xl font-bold text-primary">Ella Ribeiro</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Inteligência artificial de apoio, disponível agora para conversar por mensagem.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-foreground">
              Entre como convidado, receba um apelido automático e comece a conversa de verdade —
              sem cadastro e sem se identificar.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Link to="/ia" className="btn-primary inline-flex items-center justify-center gap-2">
                <MessageSquareText className="size-5" /> Conversar com a Ella agora
              </Link>
              <Link
                to="/conversar"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-sm font-medium text-primary transition-colors hover:bg-muted"
              >
                <HeartHandshake className="size-5" /> Falar com um voluntário
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              É uma IA — não é psicólogo e não substitui atendimento profissional.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function WaysToTalk() {
  const options = [
    {
      icon: (
        <img
          src={ellaAvatarUrl}
          alt="Ella Ribeiro"
          width={44}
          height={44}
          loading="lazy"
          decoding="async"
          className={`size-11 ${ellaAvatarClassName} ring-2 ring-brand-soft`}
        />
      ),
      title: "Converse com a Ella Ribeiro",
      text: "Um assistente de inteligência artificial que pode ouvir você, ajudar a organizar seus pensamentos e pensar em próximos passos, sem julgamentos.",
      detail: "É uma IA — não é psicólogo e não substitui atendimento profissional.",
      cta: "Conversar com a Ella",
      to: "/ia" as const,
    },
    {
      icon: <HeartHandshake className="size-6" />,
      title: "Fale com um voluntário",
      text: "Se preferir conversar com uma pessoa, você pode solicitar acolhimento de um voluntário aprovado pela equipe.",
      detail: "A disponibilidade depende da presença de voluntários e da fila de atendimento.",
      cta: "Falar com um voluntário",
      to: "/conversar" as const,
    },
    {
      icon: <Wind className="size-6" />,
      title: "Escreva ou respire um pouco",
      text: "Use o diário para organizar o que sente ou abra áudios, frases e respiração guiada quando não quiser conversar agora.",
      detail: "O diário pode guardar registros neste aparelho sem internet e sincronizar depois.",
      cta: "Ver ferramentas de calma",
      to: "/relaxar" as const,
    },
  ];

  return (
    <section id="formas-de-conversar" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
      <div className="max-w-2xl">
        <h2 className="mt-3 text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          Com quem você quer falar agora?
        </h2>
        <p className="mt-4 text-muted-foreground">
          Ella é inteligência artificial. Voluntário é uma pessoa, conforme disponibilidade. Diário
          e relaxamento ficam disponíveis para você usar no seu ritmo.
        </p>
      </div>
      <div className="mt-9 grid gap-4 md:grid-cols-5">
        {options.map((option, i) => (
          <article
            key={option.title}
            className={`p-6 sm:p-8 ${i === 0 ? "rounded-xl bg-primary text-primary-foreground md:col-span-3" : i === 1 ? "surface-card md:col-span-2" : "border-y border-border md:col-span-5 md:flex md:items-center md:gap-8"}`}
          >
            <div className="mb-4 grid size-11 place-items-center rounded-lg bg-brand-soft text-primary">
              {option.icon}
            </div>
            <h3
              className={`mt-2 text-xl font-bold sm:text-2xl ${i === 0 ? "text-primary-foreground" : "text-foreground"}`}
            >
              {option.title}
            </h3>
            <p
              className={`mt-3 text-sm leading-relaxed ${i === 0 ? "text-primary-foreground/85" : "text-muted-foreground"}`}
            >
              {option.text}
            </p>
            <p
              className={`mt-4 border-l-2 pl-3 text-xs leading-relaxed ${i === 0 ? "border-primary-foreground/50 text-primary-foreground" : "border-border text-muted-foreground"}`}
            >
              {option.detail}
            </p>
            <Link
              to={option.to}
              className={`mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90 ${i === 0 ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground"}`}
            >
              {option.cta} <ArrowRight className="size-4" />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function Origin() {
  return (
    <section id="origem" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="mt-3 text-3xl font-bold text-primary md:text-4xl">
            Criado para quem precisa desabafar sem se expor
          </h2>
        </div>
      </Reveal>

      <div className="mt-14 grid gap-10 md:grid-cols-2 md:items-center">
        <Reveal>
          <div className="space-y-5 text-[15px] leading-relaxed text-muted-foreground">
            <p>
              O <strong className="text-foreground">Desabafo Amigo</strong> foi criado para oferecer
              um espaço de conversa por mensagens para quem precisa desabafar, com apelido no app e
              limites claros sobre o que o serviço faz.
            </p>
          </div>
        </Reveal>

        <MotionStagger className="divide-y divide-border border-y border-border">
          {[
            {
              icon: <Ear className="size-5" />,
              title: "Escuta sem pressa",
              text: "Sem cronômetro, sem roteiro. Conversa no seu tempo.",
            },
            {
              icon: <Shield className="size-5" />,
              title: "Identidade protegida",
              text: "Você recebe um apelido e avatar gerados pelo app.",
            },
            {
              icon: <Users className="size-5" />,
              title: "Voluntários aprovados",
              text: "Cadastro revisado pela equipe e trilha de preparação no app.",
            },
            {
              icon: <HeartHandshake className="size-5" />,
              title: "Sem custo",
              text: "Comece a explorar o espaço de acolhimento sem custo para iniciar.",
            },
          ].map((c) => (
            <MotionItem key={c.title}>
              <OriginCard icon={c.icon} title={c.title} text={c.text} />
            </MotionItem>
          ))}
        </MotionStagger>
      </div>
    </section>
  );
}

function OriginCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="group flex gap-4 py-5">
      <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-primary">
        {icon}
      </div>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

function Mission() {
  const items = [
    {
      icon: <Shield className="size-5" />,
      title: "Apelido no app",
      text: "Você recebe um apelido e avatar únicos, gerados automaticamente para preservar sua identidade.",
    },
    {
      icon: <MessageSquareText className="size-5" />,
      title: "Conversa por mensagem",
      text: "Escreva quando puder. Sem videochamada, sem constrangimento, sem pressa.",
    },
    {
      icon: <CalendarClock className="size-5" />,
      title: "Fila e conversas",
      text: "Entre na fila para falar com um voluntário ou veja suas conversas anteriores.",
    },
    {
      icon: <Mic className="size-5" />,
      title: "Texto, imagem e áudio",
      text: "Nas conversas que permitem anexos, você pode enviar áudio ou imagem.",
    },
    {
      icon: <Lock className="size-5" />,
      title: "Privacidade explicada",
      text: "HTTPS, apelido no app e regras de acesso descritas na Política de Privacidade.",
    },
    {
      icon: <Clock className="size-5" />,
      title: "Quando houver voluntário",
      text: "O acolhimento humano depende da disponibilidade dos voluntários e da fila. Em emergência, ligue CVV 188 (24h) ou SAMU 192.",
    },
  ];
  return (
    <section id="missao" className="relative overflow-hidden bg-brand-soft/40 py-20 md:py-28">
      <div className="relative mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal as="h2" delay={100} className="mt-3 text-3xl font-bold text-primary md:text-4xl">
            Apelido, fila, diário e áudios de calma
          </Reveal>
          <Reveal as="p" delay={350} className="mt-4 text-muted-foreground">
            Recursos do app, sem promessas além do que ele realmente oferece.
          </Reveal>
          <Reveal delay={500} className="mx-auto mt-6 h-px w-16 origin-center bg-border">
            <span aria-hidden className="sr-only" />
          </Reveal>
        </div>

        <MotionStagger className="mt-14 grid gap-x-10 sm:grid-cols-2" stagger={0.08}>
          {items.map((it) => (
            <MotionItem key={it.title} className="h-full border-t border-border py-6">
              <div className="mb-4 grid size-11 place-items-center rounded-xl bg-brand-soft text-primary">
                {it.icon}
              </div>
              <p className="text-lg font-semibold text-foreground">{it.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{it.text}</p>
            </MotionItem>
          ))}
        </MotionStagger>
      </div>
    </section>
  );
}

function Journey() {
  const steps = [
    {
      icon: <Compass className="size-5" />,
      title: "Chegada",
      text: "Você entra e recebe um apelido único. Outros usuários veem seu apelido; evite compartilhar dados que identifiquem você.",
    },
    {
      icon: <MessageSquareText className="size-5" />,
      title: "Primeiro fôlego",
      text: "Escolha um horário ou entre na fila. Um voluntário aprovado pode aceitar a conversa, conforme a disponibilidade.",
    },
    {
      icon: <Ear className="size-5" />,
      title: "Ser ouvido(a)",
      text: "Fale no seu tempo. Sem roteiro, sem julgamento, sem apressamento.",
    },
    {
      icon: <Wind className="size-5" />,
      title: "Ferramentas de calma",
      text: "Exercícios de respiração, biblioteca de apoio e diário emocional pra você usar quando quiser.",
    },
    {
      icon: <BookOpen className="size-5" />,
      title: "Continuidade",
      text: "Volte sempre. Seu apelido continua o mesmo — se preferir, começa outro apelido do zero.",
    },
  ];
  return (
    <section id="como-funciona" className="relative py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="mt-3 text-3xl font-bold text-primary md:text-4xl">
              Do apelido à conversa, passo a passo
            </h2>
          </div>
        </Reveal>

        <ol className="relative mt-14 space-y-6 before:absolute before:left-6 before:top-2 before:bottom-2 before:w-px before:bg-border md:before:left-1/2">
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={i * 90}>
              <li
                className={`relative grid gap-4 pl-12 md:grid-cols-2 md:gap-10 md:pl-0 ${i % 2 ? "md:[&>div:first-child]:col-start-2" : ""}`}
              >
                <div className="surface-card p-5">
                  <div className="mb-2 flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-primary">
                      {s.icon}
                    </span>
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Passo {i + 1}
                    </p>
                  </div>
                  <p className="font-semibold text-foreground">{s.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                </div>
                <div aria-hidden className="hidden md:block" />
                <span
                  aria-hidden
                  className="absolute left-4 top-6 grid size-4 place-items-center rounded-full bg-primary ring-4 ring-background md:left-[calc(50%-8px)]"
                />
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function FAQ() {
  const items = [
    {
      q: "Preciso criar uma conta?",
      a: "Você pode começar com uma sessão de convidado, quando o acesso anônimo estiver habilitado. Para manter seu acesso em outros dispositivos, crie uma conta.",
    },
    {
      q: "Minha conversa é totalmente anônima?",
      a: "O app usa um apelido de exibição, mas isso não garante anonimato absoluto. Evite compartilhar nome completo, endereço, telefone ou outros dados que identifiquem você.",
    },
    {
      q: "Isso substitui terapia ou atendimento médico?",
      a: "Não. O Desabafo Amigo oferece apoio e escuta acolhedora, não atendimento clínico. Em emergência médica, ligue 192 (SAMU). Para apoio emocional, o CVV atende pelo 188.",
    },
    {
      q: "Como faço para ser voluntário(a)?",
      a: "Você se cadastra, passa por revisão da equipe e — depois de aprovado(a) — recebe acesso à área de atendimento.",
    },
    {
      q: "Como meus dados são tratados?",
      a: "Consulte nossa Política de Privacidade para entender quais informações são usadas, como são armazenadas e quais são seus direitos.",
    },
    {
      q: "Posso apagar meus dados?",
      a: "Você pode consultar as opções e orientações disponíveis na área Minha Privacidade ou na Política de Privacidade.",
    },
  ];
  return (
    <section id="faq" className="bg-brand-soft/40 py-20 md:py-28">
      <div className="mx-auto max-w-4xl px-6">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="mt-3 text-3xl font-bold text-primary md:text-4xl">
              Antes de entrar: conta, anonimato e limites
            </h2>
          </div>
        </Reveal>
        <Accordion
          type="single"
          collapsible
          className="mt-10 divide-y divide-border rounded-xl border border-border bg-card"
        >
          {items.map((it, i) => (
            <AccordionItem
              key={i}
              value={`item-${i}`}
              className="border-0 px-5 data-[state=open]:bg-brand-soft/40"
            >
              <AccordionTrigger className="group min-h-14 py-4 text-left text-sm font-semibold text-foreground hover:no-underline [&>svg]:hidden">
                <span className="flex-1 pr-4">{it.q}</span>
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-primary transition-colors group-data-[state=open]:bg-primary group-data-[state=open]:text-primary-foreground"
                >
                  <Plus className="size-4 transition-transform duration-300 group-data-[state=open]:rotate-45 group-data-[state=open]:scale-110" />
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-4 pr-12 text-sm leading-relaxed text-muted-foreground">
                {it.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function HowTo() {
  const steps = [
    {
      n: "01",
      title: "Entre como convidado ou crie conta",
      text: "Como convidado, sem e-mail nem senha. Com conta, só precisamos de um e-mail — nada de nome real.",
    },
    {
      n: "02",
      title: "Receba seu apelido",
      text: "O app gera automaticamente um apelido e avatar únicos pra você.",
    },
    {
      n: "03",
      title: "Comece a conversar",
      text: "Escolha conversar com a IA ou entrar na fila para falar com um voluntário.",
    },
  ];
  return (
    <section className="mx-auto max-w-6xl px-6 pb-20 md:pb-28">
      <Reveal>
        <div className="rounded-xl bg-primary p-8 text-primary-foreground md:p-12">
          <div className="grid gap-10 md:grid-cols-2 md:items-center">
            <div>
              <h2 className="mt-3 text-3xl font-bold md:text-4xl">
                Comece como convidado, sem e-mail nem senha
              </h2>
              <p className="mt-4 max-w-md text-primary-foreground/80">
                Você pode começar como convidado ou criar uma conta para manter o acesso.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/auth"
                  search={{ guest: true }}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-foreground px-6 py-3 text-sm font-semibold text-primary transition hover:opacity-90"
                >
                  Começar sem cadastro
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  to="/pro/cadastro"
                  className="inline-flex items-center gap-2 rounded-xl border border-primary-foreground/30 px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary-foreground/10"
                >
                  Quero ser voluntário(a)
                </Link>
              </div>
            </div>

            <ol className="space-y-3">
              {steps.map((s, i) => (
                <Reveal key={s.n} delay={i * 120}>
                  <li className="flex gap-4 rounded-xl border border-primary-foreground/15 p-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-foreground/20 text-sm font-bold">
                      {s.n}
                    </span>
                    <div>
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-sm text-primary-foreground/80">{s.text}</p>
                    </div>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-10 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-3">
            <Logo
              responsive
              decorative
              className="h-12 w-12 sm:h-14 sm:w-14 md:h-14 md:w-14 lg:h-16 lg:w-16"
            />
            <span className="text-base font-semibold text-primary">Desabafo Amigo</span>
          </div>
          <p className="mt-3 max-w-xs text-xs text-muted-foreground">
            Um espaço de escuta acolhedora com voluntários aprovados pela equipe. Não oferecemos
            atendimento psicológico, psiquiátrico ou médico, e não temos vínculo com esses
            profissionais.
          </p>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-foreground">Navegar</p>
          <ul className="space-y-2 text-muted-foreground">
            <li>
              <a
                href="#origem"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Nossa história
              </a>
            </li>
            <li>
              <a
                href="#missao"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Como ajudamos
              </a>
            </li>
            <li>
              <a
                href="#como-funciona"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Como funciona
              </a>
            </li>
            <li>
              <a href="#faq" className="hover:text-primary inline-flex min-h-11 items-center gap-1">
                <ChevronRight className="size-3" aria-hidden />
                Dúvidas
              </a>
            </li>
            <li>
              <Link
                to="/pro/cadastro"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Ser voluntário(a)
              </Link>
            </li>
            <li>
              <Link
                to="/sobre"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Sobre
              </Link>
            </li>
            <li>
              <Link
                to="/impacto"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Impacto
              </Link>
            </li>
            <li>
              <Link
                to="/privacidade"
                className="hover:text-primary inline-flex min-h-11 items-center gap-1"
              >
                <ChevronRight className="size-3" aria-hidden />
                Privacidade
              </Link>
            </li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="mb-3 font-semibold text-foreground">Em emergência</p>
          <ul className="space-y-2 text-muted-foreground">
            <li>
              <strong className="text-foreground">CVV:</strong>{" "}
              <a
                href="tel:188"
                className="inline-flex min-h-11 items-center hover:text-primary hover:underline"
              >
                188 (24h, gratuito)
              </a>
            </li>
            <li>
              <strong className="text-foreground">SAMU:</strong>{" "}
              <a
                href="tel:192"
                className="inline-flex min-h-11 items-center hover:text-primary hover:underline"
              >
                192
              </a>
            </li>
            <li>
              <strong className="text-foreground">Polícia:</strong>{" "}
              <a
                href="tel:190"
                className="inline-flex min-h-11 items-center hover:text-primary hover:underline"
              >
                190
              </a>
            </li>
            <li>
              <strong className="text-foreground">Bombeiros:</strong>{" "}
              <a href="tel:193" className="hover:text-primary hover:underline">
                193
              </a>
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            O Desabafo Amigo não substitui atendimento de urgência.
          </p>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-4 text-xs text-muted-foreground md:flex-row">
          <p>{`© ${new Date().getFullYear()} Desabafo Amigo.`}</p>
        </div>
      </div>
    </footer>
  );
}
