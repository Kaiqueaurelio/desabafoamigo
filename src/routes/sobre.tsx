import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Shield, Users } from "lucide-react";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/sobre")({
  component: SobrePage,
  head: () => ({
    meta: [
      { title: "Sobre — Desabafo Amigo" },
      {
        name: "description",
        content:
          "Conheça o Desabafo Amigo: conversa por mensagens com IA ou voluntários aprovados, com apelido no app.",
      },
      { property: "og:title", content: "Sobre — Desabafo Amigo" },
      {
        property: "og:description",
        content: "Como o Desabafo Amigo funciona e quais são seus limites.",
      },
      { property: "og:url", content: "https://desabafoamigo.lovable.app/sobre" },
    ],
    links: [{ rel: "canonical", href: "https://desabafoamigo.lovable.app/sobre" }],
  }),
});

function SobrePage() {
  return (
    <main id="conteudo" className="mx-auto max-w-3xl px-4 py-16">
      <div className="mb-8 flex items-center justify-between">
        <Logo size={48} />
        <Link to="/" className="text-sm text-primary hover:underline">
          ← Início
        </Link>
      </div>

      <h1 className="text-4xl font-bold text-primary">Nossa história</h1>
      <p className="mt-4 text-lg leading-relaxed text-foreground/90">
        O Desabafo Amigo é um espaço de conversa por mensagens para quem precisa desabafar. Você
        pode falar com a Ella Ribeiro, uma inteligência artificial de apoio, ou entrar na fila para
        conversar com um voluntário aprovado, conforme a disponibilidade.
      </p>
      <p className="mt-4 leading-relaxed text-foreground/80">
        O serviço não é atendimento psicológico, psiquiátrico ou médico e não substitui ajuda
        profissional ou de emergência.
      </p>
      <p className="mt-4 leading-relaxed text-foreground/80">
        Por isso o app funciona do jeito que funciona: seu apelido é gerado por nós, seu avatar é
        aleatório, as mensagens de conversas encerradas são apagadas automaticamente após 7 dias,
        capturas de tela são desestimuladas dos dois lados, e os voluntários passam por aprovação
        antes de atender. Em situações de segurança, administradores podem ler e intervir numa
        conversa — está explicado na página de Privacidade.
      </p>

      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        <Pilar
          icon={<Heart className="size-5" />}
          title="Escuta acolhedora"
          desc="Sem julgamento, sem pressa, sem receita pronta."
        />
        <Pilar
          icon={<Shield className="size-5" />}
          title="Privacidade explicada"
          desc="Apelido gerado pelo app e mensagens apagadas 7 dias após o fim da conversa."
        />
        <Pilar
          icon={<Users className="size-5" />}
          title="Voluntários aprovados"
          desc="Cadastro revisado e trilha de preparação no app."
        />
      </div>

      <div className="mt-12 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-xl font-semibold text-foreground">O que nós NÃO somos</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Não somos serviço de psicologia, psiquiatria ou medicina. Não substituímos terapia nem
          atendimento clínico. Em situações de risco à vida, oriente-se ao <strong>CVV 188</strong>{" "}
          (24h, gratuito) ou ao SAMU 192.
        </p>
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/conversar" className="btn-primary">
          Preciso conversar
        </Link>
        <Link
          to="/seja-voluntario"
          className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:border-primary/40"
        >
          Quero ser voluntário(a)
        </Link>
      </div>
    </main>
  );
}

function Pilar({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-2 grid size-10 place-items-center rounded-xl bg-brand-soft text-primary">
        {icon}
      </div>
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
    </div>
  );
}
