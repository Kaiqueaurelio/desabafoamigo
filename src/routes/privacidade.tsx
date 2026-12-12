import { createFileRoute } from "@tanstack/react-router";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { ShieldCheck, Lock, Trash2, Eye, Clock, FileWarning } from "lucide-react";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Privacidade e Segurança — Desabafo Amigo" },
      {
        name: "description",
        content:
          "Como o Desabafo Amigo protege seus dados: apelido gerado pelo app, retenção curta, criptografia em trânsito e direito de apagar sua conta.",
      },
      { property: "og:title", content: "Privacidade e Segurança — Desabafo Amigo" },
      {
        property: "og:description",
        content:
          "Transparência sobre o que coletamos, por quanto tempo guardamos e como você pode apagar tudo.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const items = [
    {
      icon: Eye,
      title: "Anonimato por padrão",
      body: "Você entra com um apelido gerado pelo app (ex: “Lua Serena”) e um avatar aleatório. Não pedimos CPF ou documento. Voluntários informam nome e credenciais na candidatura, e o plano de segurança pode guardar um contato de emergência se você preencher.",
    },
    {
      icon: Lock,
      title: "Criptografia em trânsito",
      body: "Toda comunicação usa HTTPS/TLS (criptografia em trânsito). Anexos ficam em área privada com links temporários de curta duração (2 minutos). Isso não é criptografia de ponta a ponta.",
    },
    {
      icon: Clock,
      title: "Retenção mínima",
      body: "Mensagens de conversas encerradas ficam no seu histórico e são apagadas automaticamente após 7 dias do encerramento. Registros de incidentes de segurança, após 90 dias. A memória opcional do Ella Ribeiro é separada e você escolhe o prazo em Minha Privacidade.",
    },
    {
      icon: ShieldCheck,
      title: "Quem pode ler suas mensagens",
      body: "No dia a dia, só você e o voluntário da sua conversa. Em situações de segurança — denúncia, risco alto ou plantão de crise — administradores podem ler e intervir na conversa para proteger as pessoas envolvidas. Não prometemos que ninguém da equipe jamais verá uma conversa.",
    },
    {
      icon: FileWarning,
      title: "Denúncia e moderação",
      body: "Você pode denunciar qualquer conversa. Voluntários passam por aprovação humana antes de atender. Incidentes reincidentes bloqueiam contas automaticamente.",
    },
    {
      icon: Trash2,
      title: "Direito ao esquecimento (LGPD)",
      body: "Você pode exportar seus dados e apagar sua conta em Meus dados. A exclusão remove conta, histórico, anexos enviados e exportações anteriores; registros de segurança e auditoria podem ser mantidos pelo prazo de retenção abaixo. Não é possível desfazer.",
    },
  ];
  return (
    <main className="min-h-dvh bg-background px-6 py-16">
      <div className="mx-auto max-w-3xl">
        <PublicPageHeader />
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Privacidade e Segurança</h1>
        <p className="mt-4 text-muted-foreground">
          Escuta acolhedora só funciona quando você confia no espaço. Aqui está, em linguagem
          simples, o que fazemos para proteger você.
        </p>

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, body }) => (
            <article key={title} className="rounded-2xl border border-border bg-card p-5">
              <Icon className="size-5 text-primary" aria-hidden />
              <h2 className="mt-3 text-base font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </article>
          ))}
        </section>

        <section className="mt-10 space-y-4 text-sm text-muted-foreground">
          <h2 className="text-lg font-semibold text-foreground">O que coletamos</h2>
          <p>
            E-mail (para acesso, quando há cadastro), apelido gerado, avatar gerado, mensagens e
            anexos de conversas, humor e notas do diário, plano de segurança (se preenchido),
            avaliação da conversa, memória opcional da IA e metadados técnicos de segurança (data,
            idioma, endereço IP e navegador em registros de incidente e tentativas de verificação).
            Parte das preferências e do histórico da IA fica guardada só neste aparelho, no
            armazenamento do navegador.
          </p>
          <h2 className="text-lg font-semibold text-foreground">O que não coletamos</h2>
          <p>
            Documento, endereço ou cookies de publicidade. Telefone só se você informar um contato
            de emergência no plano de segurança.
          </p>
          <h2 className="text-lg font-semibold text-foreground">
            Análise de uso (Microsoft Clarity)
          </h2>
          <p>
            Somente com o seu consentimento explícito, usamos o Microsoft Clarity para mapas de
            calor e gravações de sessão com a finalidade de entender onde as pessoas travam e
            melhorar o aplicativo. Ele funciona apenas nas páginas públicas e no Relaxar/Apoio —
            nunca no chat com a Ella, conversas com voluntários, diário, fila, plano de segurança,
            área administrativa ou telas de acesso — e os campos de texto são mascarados. Sem o seu
            consentimento, nada é carregado nem enviado à Microsoft. Você pode revogar a qualquer
            momento em Minha Privacidade, e a revogação apaga os cookies do Clarity neste aparelho.
          </p>
          <h2 className="text-lg font-semibold text-foreground">Terceiros</h2>
          <p>
            Banco de dados e autenticação: Supabase. Respostas de IA: NVIDIA NIM e, como reserva,
            gateway de IA da Lovable. Transcrição de áudio: gateway da Lovable (modelo OpenAI).
            Leitura em voz alta: voz do navegador. Hospedagem do site: Lovable e Vercel.
            Notificações push: serviço de push do navegador do aparelho, conforme os recursos
            habilitados no servidor. Análise de uso com consentimento: Microsoft Clarity (mapas de
            calor e gravações de sessão fora das telas sensíveis, com mascaramento). Nenhum dado é
            vendido.
          </p>
          <h2 className="text-lg font-semibold text-foreground">Contato</h2>
          <p>
            Dúvidas ou pedidos LGPD: escreva para{" "}
            <a className="underline" href="mailto:privacidade@desabafo.br">
              privacidade@desabafo.br
            </a>
            .
          </p>
        </section>

        <p className="mt-10 text-xs text-muted-foreground">Última atualização: dezembro de 2026.</p>
      </div>
    </main>
  );
}
