import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withPendingDatabaseTypes } from "@/lib/pending-database-types";
import {
  CalendarClock,
  Users,
  NotebookPen,
  BookOpen,
  Volume2,
  Loader2,
  ChevronDown,
  HeartHandshake,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { avatarUrl } from "@/lib/avatar";
import { MoodCheckIn } from "@/components/MoodCheckIn";
import { BreathingButton } from "@/components/BreathingExercise";
import { OnboardingTour } from "@/components/OnboardingTour";
import { ComfortPhrase } from "@/components/ComfortPhrase";
import { FollowUpPrompt } from "@/components/FollowUpPrompt";
import { VolunteerTrainingBanner } from "@/components/VolunteerTrainingBanner";
import { PushNotificationCard } from "@/components/PushNotificationCard";
import { CozyHome } from "@/components/CozyHome";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";

export const Route = createFileRoute("/_authenticated/inicio")({
  component: Home,
});

type Appt = {
  id: string;
  scheduled_at: string;
  topic: string;
  status: string;
  professional_id: string;
  patient_id: string;
};

const PAGE_SIZE = 5;

function Home() {
  const [upcoming, setUpcoming] = useState<Appt[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [alias, setAlias] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [aliasLoaded, setAliasLoaded] = useState<boolean>(false);
  const [me, setMe] = useState<string>("");
  const [visible, setVisible] = useState<number>(0);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [initialLoading, setInitialLoading] = useState<boolean>(true);

  async function fetchPage(userId: string, from: number, to: number) {
    const { data } = await supabase
      .from("appointments")
      .select("id, scheduled_at, topic, status, professional_id, patient_id")
      .eq("patient_id", userId)
      .in("status", ["scheduled", "in_progress"])
      .order("scheduled_at", { ascending: true })
      .range(from, to);
    const rows = (data ?? []) as Appt[];
    const ids = Array.from(new Set(rows.map((a) => a.professional_id)));
    if (ids.length) {
      const { data: pros } = await withPendingDatabaseTypes(supabase)
        .from("volunteer_public_profiles")
        .select("user_id, full_name, specialty")
        .in("user_id", ids);
      const map: Record<string, string> = {};
      (pros ?? []).forEach((p) => {
        map[p.user_id] = `${p.full_name}${p.specialty ? " · " + p.specialty : ""}`;
      });
      setNames((prev) => ({ ...prev, ...map }));
    }
    return rows;
  }

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        setInitialLoading(false);
        return;
      }
      setMe(u.user.id);
      try {
        setAlias(localStorage.getItem(`desabafo:alias:${u.user.id}`) ?? "");
      } catch {
        // Apelido será buscado abaixo.
      }

      const [{ data: prof }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("display_name").eq("user_id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      ]);
      setIsAdmin((roles ?? []).some((r) => r.role === "admin"));
      setAlias(prof?.display_name ?? "");
      setAliasLoaded(true);
      try {
        if (prof?.display_name)
          localStorage.setItem(`desabafo:alias:${u.user.id}`, prof.display_name);
      } catch {
        // Cache opcional.
      }

      // fetch PAGE_SIZE + 1 to know if there are more pages
      const rows = await fetchPage(u.user.id, 0, PAGE_SIZE);
      setHasMore(rows.length > PAGE_SIZE);
      setUpcoming(rows.slice(0, PAGE_SIZE));
      setVisible(PAGE_SIZE);
      setInitialLoading(false);
    })();
  }, []);

  async function loadMore() {
    if (!me || loadingMore) return;
    setLoadingMore(true);
    const from = visible;
    const to = visible + PAGE_SIZE;
    const rows = await fetchPage(me, from, to);
    setUpcoming((prev) => [...prev, ...rows.slice(0, PAGE_SIZE)]);
    setHasMore(rows.length > PAGE_SIZE);
    setVisible(visible + PAGE_SIZE);
    setLoadingMore(false);
  }

  return (
    <div id="conteudo" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <OnboardingTour />

      <VolunteerTrainingBanner />
      <FollowUpPrompt />

      {/* Hero card */}
      <section className="surface-card p-6 sm:p-8">
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 sm:gap-5">
          {alias || aliasLoaded ? (
            <img
              src={avatarUrl(alias || (isAdmin ? "Administrador" : "Visitante"), 128)}
              alt="Seu símbolo no Desabafo Amigo"
              className="size-14 shrink-0 rounded-full object-cover ring-2 ring-brand-soft sm:size-16"
            />
          ) : (
            <Skeleton aria-hidden className="size-14 shrink-0 rounded-full sm:size-16" />
          )}
          <div className="min-w-0">
            {alias || aliasLoaded ? (
              <h1 className="break-words text-xl font-bold text-primary sm:text-2xl">
                {alias ? `Olá, ${alias}` : isAdmin ? "Olá, Administrador" : "Olá"}
              </h1>
            ) : (
              <div role="status" aria-label="Carregando seu espaço">
                <Skeleton aria-hidden className="h-7 w-44 max-w-full" />
              </div>
            )}
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              {alias
                ? "Apelido gerado pelo app para preservar sua identidade."
                : isAdmin
                  ? "Conta de administração — você está no espaço do usuário comum."
                  : "Seu espaço para desabafar com apelido, sem pressa."}
            </p>
          </div>
        </div>
        <div className="relative mt-5">
          <ComfortPhrase />
        </div>
      </section>

      {me && <CozyHome userId={me} alias={alias} />}

      <section className="mt-6" aria-labelledby="choose-conversation">
        <div className="mb-3">
          <h2 id="choose-conversation" className="text-lg font-bold text-primary sm:text-xl">
            O que você precisa agora?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Escolha um caminho. Você pode mudar de ideia e voltar quando quiser.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/ia"
            className="group interactive surface-card p-5 transition-colors hover:border-primary/45 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <img
                src={ellaAvatarUrl}
                alt="Ella Ribeiro"
                className={`size-12 shrink-0 ${ellaAvatarClassName} ring-2 ring-brand-soft`}
              />
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                IA
              </span>
            </div>
            <h3 className="mt-4 text-base font-bold text-foreground">
              Conversar com a Ella Ribeiro
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              A Ella é uma inteligência artificial de apoio. Ela não é psicóloga nem substitui uma
              pessoa.
            </p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
              Começar conversa{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
          <Link
            to="/conversar"
            className="group interactive surface-card p-5 transition-colors hover:border-primary/40 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-primary">
                <HeartHandshake className="size-6" />
              </span>
              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                Humano
              </span>
            </div>
            <h3 className="mt-4 text-base font-bold text-foreground">Conversar com voluntário</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Entre na fila para falar com uma pessoa aprovada pela equipe, conforme
              disponibilidade.
            </p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">
              Entrar na fila{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </section>

      <div className="mt-6">
        <PushNotificationCard />
      </div>

      {/* Wellbeing band */}
      <section className="mt-6 grid gap-4 md:grid-cols-2">
        {me && <MoodCheckIn userId={me} />}
        <div className="flex flex-col justify-center rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-semibold text-foreground">Precisa se acalmar agora?</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Uma pausa curta, sem precisar conversar agora.
          </p>
          <div className="mt-3">
            <BreathingButton />
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Outros caminhos
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <QuickCard
            to="/conversar"
            icon={<Users className="size-5" />}
            title="Fila de voluntários"
            desc="Falar com uma pessoa"
            tone="primary"
          />
          <QuickCard
            to="/consultas"
            icon={<CalendarClock className="size-5" />}
            title="Minhas conversas"
            desc="Conversas anteriores"
          />
          <QuickCard
            to="/diario"
            icon={<NotebookPen className="size-5" />}
            title="Meu diário"
            desc="Escreva no seu ritmo"
          />
          <QuickCard
            to="/relaxar"
            icon={<Volume2 className="size-5" />}
            title="Relaxar"
            desc="Áudios e frases"
          />
          <QuickCard
            to="/apoio"
            icon={<BookOpen className="size-5" />}
            title="Central de apoio"
            desc="Técnicas e emergência"
          />
        </div>
      </section>

      {/* Recent conversations */}
      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Conversas recentes
          </h2>
          {upcoming.length > 0 && (
            <Link to="/consultas" className="text-xs font-medium text-primary hover:underline">
              Ver todas
            </Link>
          )}
        </div>
        {initialLoading ? (
          <div className="space-y-2" aria-busy="true" aria-live="polite">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <div className="min-w-0 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                  <div className="space-y-2 text-right">
                    <Skeleton className="ml-auto h-3 w-14" />
                    <Skeleton className="ml-auto h-3 w-10" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : upcoming.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Nenhuma conversa por aqui ainda. Quando quiser, este espaço guarda o caminho de volta.
            </p>
            <Link to="/conversar" className="btn-primary mt-4 inline-block">
              Conversar agora
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-2">
              {upcoming.map((a) => (
                <li key={a.id}>
                  <Link
                    to="/consulta/$id"
                    params={{ id: a.id }}
                    className="interactive grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/40 hover:shadow-sm"
                  >
                    <div className="min-w-0">
                      <p
                        className="line-clamp-1 break-words text-sm font-medium text-foreground sm:text-base"
                        title={a.topic}
                      >
                        {a.topic}
                      </p>
                      <p
                        className="line-clamp-1 break-words text-xs text-muted-foreground"
                        title={names[a.professional_id] ?? "Voluntário(a)"}
                      >
                        {names[a.professional_id] ?? "Voluntário(a)"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-medium text-primary sm:text-sm">
                        {new Date(a.scheduled_at).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </p>
                      <p className="text-[11px] text-muted-foreground sm:text-xs">
                        {new Date(a.scheduled_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {hasMore && (
              <div className="mt-4 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="interactive gap-2"
                  aria-label="Carregar mais conversas"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden /> Carregando…
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-4" aria-hidden /> Carregar mais
                    </>
                  )}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <p className="mt-10 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
        O Desabafo Amigo oferece <strong>escuta acolhedora por voluntários aprovados</strong>. Não é
        um serviço de psicologia, psiquiatria ou medicina, e não temos vínculo com esses
        profissionais.
      </p>

      {/* espaço para o botão de emergência flutuante não cobrir o rodapé */}
      <div aria-hidden className="h-24" />
    </div>
  );
}

function QuickCard({
  to,
  icon,
  title,
  desc,
  tone,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  tone?: "primary";
}) {
  return (
    <Link
      to={to}
      className={`group interactive hover-lift block rounded-2xl border p-5 ${
        tone === "primary"
          ? "border-primary/30 bg-card hover:border-primary/50"
          : "border-border bg-card hover:border-primary/40"
      }`}
    >
      <div
        aria-hidden
        className={`mb-3 grid size-10 place-items-center rounded-lg ${
          tone === "primary" ? "bg-primary/15 text-primary" : "bg-brand-soft text-primary"
        }`}
      >
        {icon}
      </div>
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>
    </Link>
  );
}
