import { secureSignOut } from "@/lib/secureSignOut";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { EmergencyButton } from "@/components/EmergencyButton";
import { supabase } from "@/integrations/supabase/client";
import { avatarUrl } from "@/lib/avatar";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";
import { completePendingVolunteerApplication } from "@/lib/volunteerApplication";
import { useSidebarToggle } from "@/lib/useSidebarToggle";
import {
  Home,
  Users,
  CalendarClock,
  UserCog,
  LogOut,
  ShieldCheck,
  HeartHandshake,
  NotebookPen,
  BookOpen,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Ellipsis,
  X,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { RouteFade } from "@/components/RouteFade";
import { RoutePending } from "@/components/RoutePending";
import { UpdateAppButton } from "@/components/UpdateAppButton";
import type { User } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type NavIcon = React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

function EllaIcon({ className }: { className?: string; "aria-hidden"?: boolean }) {
  return (
    <img
      src={ellaAvatarUrl}
      alt=""
      aria-hidden
      className={`${className ?? ""} shrink-0 ${ellaAvatarClassName}`}
    />
  );
}

export function AppShell({
  children,
  user,
  isPro,
  isAdmin,
}: {
  children: ReactNode;
  user: User;
  isPro: boolean;
  isAdmin: boolean;
}) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Durante a troca de rota, não manter a tela anterior visível: skeleton imediato.
  const isNavigating = useRouterState({ select: (s) => s.isLoading });
  const [alias, setAlias] = useState<string>("");
  const { collapsed, toggle } = useSidebarToggle("ui:appSidebarCollapsed");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    document.getElementById("conteudo")?.scrollTo({ top: 0 });
  }, [pathname]);

  useEffect(() => {
    void completePendingVolunteerApplication(user);
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const metadataName =
        typeof user.user_metadata?.display_name === "string"
          ? user.user_metadata.display_name
          : typeof user.user_metadata?.name === "string"
            ? user.user_metadata.name
            : "";
      if (metadataName && !cancelled) setAlias(metadataName);

      const { data, error } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!cancelled && !error && data?.display_name) setAlias(data.display_name);
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.user_metadata]);

  const aliasLabel =
    alias || (isAdmin ? "Administrador" : user.is_anonymous ? "Visitante" : "Seu apelido");

  async function signOut() {
    if (!window.confirm("Sair da conta agora?")) return;
    await secureSignOut();
    navigate({ to: "/auth" });
  }

  // Menu principal enxuto: respiração fica dentro de Apoio e privacidade
  // dentro de Configurações, sem destinos duplicados.
  const patientNav = [
    { to: "/inicio", label: "Início", icon: Home },
    { to: "/ia", label: "Ella Ribeiro", icon: EllaIcon },
    { to: "/conversar", label: "Falar com pessoa", icon: HeartHandshake },
    { to: "/consultas", label: "Minhas conversas", icon: CalendarClock },
    { to: "/diario", label: "Meu diário", icon: NotebookPen },
    { to: "/apoio", label: "Relaxar e apoio", icon: BookOpen },
    { to: "/configuracoes", label: "Configurações", icon: Settings },
  ] as const;

  const proNav = [
    { to: "/pro/fila", label: "Fila de voluntários", icon: Users },
    { to: "/pro", label: "Agenda de atendimentos", icon: CalendarClock },
    { to: "/pro/perfil", label: "Meu perfil", icon: UserCog },
  ] as const;

  // Ambientes separados: o menu mostra SOMENTE os itens do ambiente atual.
  // Usuário comum nunca vê itens de voluntário/admin; quem tem papel troca
  // de ambiente pela porta explícita do seletor (AreaSwitcher).
  const area: "usuario" | "voluntario" =
    isPro && pathname.startsWith("/pro") ? "voluntario" : "usuario";
  const areaNav = area === "voluntario" ? proNav : patientNav;
  const areaTitle = area === "voluntario" ? "Voluntário(a)" : "Meu espaço";

  const isActive = (to: string) => {
    if (to === "/pro") return pathname === "/pro";
    if (to === "/apoio")
      return ["/apoio", "/relaxar", "/respirar"].some(
        (path) => pathname === path || pathname.startsWith(path + "/"),
      );
    if (to === "/configuracoes")
      return [
        "/configuracoes",
        "/minha-privacidade",
        "/meus-dados",
        "/transparencia",
        "/plano-seguranca",
      ].some((path) => pathname === path || pathname.startsWith(path + "/"));
    if (to === "/conversar")
      return (
        pathname === "/conversar" || pathname === "/minha-fila" || pathname.startsWith("/consulta/")
      );
    return pathname === to || pathname.startsWith(to + "/");
  };

  return (
    <div
      className="flex h-dvh min-h-0 w-full max-w-full overflow-hidden bg-background"
      style={{ "--app-sidebar-width": collapsed ? "3.5rem" : "16rem" } as React.CSSProperties}
    >
      {!collapsed && (
        <aside className="hidden h-full min-h-0 w-64 shrink-0 flex-col border-r border-border bg-card md:flex animate-fade-in">
          <Link
            to="/inicio"
            aria-label="Desabafo Amigo — ir para o início"
            className="group flex items-center gap-3 border-b border-border px-5 py-4 transition-colors hover:bg-brand-soft/40"
          >
            <span className="relative grid size-12 place-items-center rounded-lg bg-brand-soft ring-1 ring-border">
              <Logo responsive decorative priority className="relative h-10 w-10" />
            </span>
            <div className="leading-tight flex-1">
              <p className="text-base font-semibold text-primary">Desabafo Amigo</p>
              <p className="text-[10px] text-muted-foreground">Escuta acolhedora</p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggle();
              }}
              aria-label="Fechar menu lateral"
              title="Fechar menu"
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <PanelLeftClose className="size-4" />
            </button>
          </Link>
          {(isAdmin || isPro) && <AreaSwitcher isAdmin={isAdmin} isPro={isPro} current={area} />}
          <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3" aria-label={areaTitle}>
            <NavGroup title={areaTitle}>
              {areaNav.map((it) => (
                <NavItem
                  key={it.to}
                  to={it.to}
                  label={it.label}
                  icon={it.icon}
                  active={isActive(it.to)}
                  highlight={false}
                />
              ))}
            </NavGroup>
          </nav>
          <div className="border-t border-border p-3">
            <div className="mb-2 flex items-center gap-2 px-1">
              <img
                src={avatarUrl(alias || aliasLabel, 64)}
                alt=""
                className="size-8 shrink-0 rounded-full ring-1 ring-border"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{aliasLabel}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {isAdmin
                    ? "Conta de administração"
                    : isPro
                      ? "Conta de voluntário"
                      : "Apelido do app"}
                </p>
              </div>
            </div>
            <UpdateAppButton />
            <button
              onClick={signOut}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
            >
              <LogOut className="size-4" /> Sair
            </button>
          </div>
        </aside>
      )}

      {collapsed && (
        <TooltipProvider delayDuration={150} skipDelayDuration={0}>
          <aside className="hidden h-full min-h-0 w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-card py-3 md:flex animate-fade-in">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggle}
                  aria-label="Abrir menu lateral"
                  className="interactive grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <PanelLeftOpen aria-hidden className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                Abrir menu
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/inicio"
                  aria-label="Início"
                  className="interactive mt-1 grid size-10 place-items-center rounded-xl bg-brand-soft ring-1 ring-border"
                >
                  <Logo responsive decorative priority className="h-7 w-7" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                Início — Desabafo Amigo
              </TooltipContent>
            </Tooltip>

            <div className="mt-2 flex flex-col items-center gap-1">
              {areaNav.map((it) => {
                const active = isActive(it.to);
                return (
                  <Tooltip key={it.to}>
                    <TooltipTrigger asChild>
                      <Link
                        to={it.to}
                        aria-label={it.label}
                        aria-current={active ? "page" : undefined}
                        className={`interactive grid size-10 place-items-center rounded-xl ${active ? "nav-active-rail" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                      >
                        <it.icon aria-hidden className="size-4" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={8}>
                      {it.label}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>

            <div className="mt-auto flex flex-col items-center gap-1">
              {isPro && area !== "voluntario" && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/pro/fila"
                      aria-label="Entrar na área do voluntário"
                      className="interactive grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Users aria-hidden className="size-4" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    Área do voluntário
                  </TooltipContent>
                </Tooltip>
              )}
              {isAdmin && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/admin"
                      aria-label="Entrar na Administração"
                      className="interactive grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground hover:opacity-90"
                    >
                      <ShieldCheck aria-hidden className="size-4" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    Entrar na Administração
                  </TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={signOut}
                    aria-label="Sair"
                    className="interactive grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <LogOut aria-hidden className="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  Sair da conta
                </TooltipContent>
              </Tooltip>
            </div>
          </aside>
        </TooltipProvider>
      )}

      <div className="flex h-full min-h-0 min-w-0 flex-1 basis-0 flex-col overflow-hidden">
        <header className="hidden shrink-0 items-center justify-end border-b border-border bg-card px-6 py-2 md:flex">
          <EmergencyButton />
        </header>
        <header className="safe-top grid w-full max-w-full shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-card px-2 py-2.5 md:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Abrir menu de navegação"
                className="interactive grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Menu aria-hidden className="size-5" />
              </button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex w-[85vw] max-w-sm flex-col gap-0 p-0 sm:max-w-sm"
            >
              <SheetHeader className="border-b border-border px-5 py-4 text-left">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-lg bg-brand-soft ring-1 ring-border">
                    <Logo responsive decorative priority className="h-9 w-9" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <SheetTitle className="text-base font-semibold text-primary">
                      Desabafo Amigo
                    </SheetTitle>
                    <SheetDescription className="text-[11px] text-muted-foreground">
                      Escuta acolhedora
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              {(isAdmin || isPro) && (
                <div className="px-3 pt-3">
                  <AreaSwitcher isAdmin={isAdmin} isPro={isPro} current={area} />
                </div>
              )}
              <nav aria-label="Navegação" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
                <MobileNavGroup title={areaTitle}>
                  {areaNav.map((it) => {
                    const active = isActive(it.to);
                    return (
                      <MobileNavItem
                        key={it.to}
                        to={it.to}
                        label={it.label}
                        Icon={it.icon}
                        active={active}
                        highlight={false}
                      />
                    );
                  })}
                </MobileNavGroup>
              </nav>

              <div className="border-t border-border p-3">
                <div className="mb-2 flex items-center gap-2 px-2">
                  <img
                    src={avatarUrl(alias || aliasLabel, 64)}
                    alt=""
                    className="size-9 shrink-0 rounded-full ring-1 ring-border"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{aliasLabel}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {isAdmin
                        ? "Conta de administração"
                        : isPro
                          ? "Conta de voluntário"
                          : "Apelido do app"}
                    </p>
                  </div>
                  <SheetClose asChild>
                    <button
                      aria-label="Fechar menu"
                      className="interactive grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  </SheetClose>
                </div>
                <button
                  onClick={signOut}
                  className="interactive flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <LogOut aria-hidden className="size-4" /> Sair da conta
                </button>
              </div>
            </SheetContent>
          </Sheet>

          <Link
            to="/inicio"
            aria-label="Desabafo Amigo — ir para o início"
            className="flex min-w-0 max-w-full items-center justify-center gap-2 overflow-hidden rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Logo responsive decorative priority className="h-9 w-9 shrink-0" />
            <span className="truncate text-sm font-semibold text-primary sm:text-base">
              Desabafo Amigo
            </span>
          </Link>

          <EmergencyButton />
        </header>

        <main
          id="conteudo"
          tabIndex={-1}
          key={pathname}
          className="min-h-0 min-w-0 flex-1 overflow-x-clip overflow-y-auto pb-28 md:pb-6"
        >
          {user.is_anonymous && (
            <div className="border-b border-primary/15 bg-brand-soft/70 px-3 py-3 sm:px-6">
              <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary">
                    Você está usando como visitante
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Finalize seu cadastro para recuperar o acesso e continuar suas conversas em
                    outro aparelho.
                  </p>
                </div>
                <Link
                  to="/finalizar-cadastro"
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                >
                  Manter minha conta
                </Link>
              </div>
            </div>
          )}
          {isNavigating ? <RoutePending /> : <RouteFade>{children}</RouteFade>}
        </main>
        <nav
          aria-label="Navegação principal"
          className="grid shrink-0 grid-cols-5 border-t border-border bg-card safe-bottom md:hidden"
        >
          {(area === "voluntario"
            ? [
                { to: "/pro/fila", label: "Fila", icon: Users },
                { to: "/pro", label: "Agenda", icon: CalendarClock },
                { to: "/pro/perfil", label: "Perfil", icon: UserCog },
                { to: "/inicio", label: "Espaço", icon: Home },
              ]
            : [
                { to: "/inicio", label: "Início", icon: Home },
                { to: "/ia", label: "Ella", icon: EllaIcon },
                { to: "/conversar", label: "Pessoa", icon: HeartHandshake },
                { to: "/apoio", label: "Relaxar", icon: BookOpen },
              ]
          ).map((it) => {
            const active = isActive(it.to);
            return (
              <Link
                key={it.to}
                to={it.to}
                aria-current={active ? "page" : undefined}
                aria-label={it.label}
                className={`interactive relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-2 text-[10px] ${active ? "nav-active-tab" : "text-muted-foreground hover:text-foreground"}`}
              >
                <it.icon aria-hidden className="size-5" />
                <span className={active ? "font-semibold" : undefined}>{it.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Mais opções"
            className="interactive flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 py-2 text-[10px] text-muted-foreground hover:text-foreground"
          >
            <Ellipsis aria-hidden className="size-5" />
            <span>Mais</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function NavItem({
  to,
  label,
  icon: Icon,
  active,
  highlight,
}: {
  to: string;
  label: string;
  icon: NavIcon;
  active: boolean;
  highlight?: boolean;
}) {
  const base = "interactive flex items-center gap-3 rounded-lg px-3 py-2 text-sm";
  const cls = active
    ? "nav-active-row"
    : highlight
      ? "bg-secondary text-secondary-foreground hover:bg-muted"
      : "text-foreground hover:bg-muted";
  return (
    <Link to={to} aria-current={active ? "page" : undefined} className={`${base} ${cls}`}>
      <Icon aria-hidden className={`size-4 ${highlight && !active ? "text-primary" : ""}`} />
      <span className={active ? "font-semibold" : undefined}>{label}</span>
    </Link>
  );
}

function MobileNavGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

function MobileNavItem({
  to,
  label,
  Icon,
  active,
  highlight,
}: {
  to: string;
  label: string;
  Icon: NavIcon;
  active: boolean;
  highlight?: boolean;
}) {
  const base = "interactive flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-[15px]";
  const cls = active
    ? "nav-active-row"
    : highlight
      ? "bg-secondary text-secondary-foreground hover:bg-muted"
      : "text-foreground hover:bg-muted";
  return (
    <Link to={to} aria-current={active ? "page" : undefined} className={`${base} ${cls}`}>
      <Icon
        aria-hidden
        className={`size-5 shrink-0 ${highlight && !active ? "text-primary" : ""}`}
      />
      <span className={`min-w-0 flex-1 break-words leading-tight ${active ? "font-semibold" : ""}`}>
        {label}
      </span>
    </Link>
  );
}

/**
 * Porta entre ambientes: usuário comum, voluntário e administração são
 * ambientes distintos — os menus nunca se misturam. Quem tem papel troca
 * de ambiente aqui, de forma explícita; quem não tem, nem vê a porta.
 */
function AreaSwitcher({
  isAdmin,
  isPro,
  current,
}: {
  isAdmin: boolean;
  isPro: boolean;
  current: "usuario" | "voluntario" | "admin";
}) {
  const areas = [
    { id: "usuario" as const, to: "/inicio", label: "Meu espaço" },
    ...(isPro ? [{ id: "voluntario" as const, to: "/pro/fila", label: "Voluntário" }] : []),
    ...(isAdmin ? [{ id: "admin" as const, to: "/admin", label: "Administração" }] : []),
  ];
  const currentLabel = areas.find((a) => a.id === current)?.label ?? "Meu espaço";
  return (
    <div className="border-b border-border p-3 pb-2">
      <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Você está em: {currentLabel}
      </p>
      <div
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
        role="group"
        aria-label="Trocar de área"
      >
        {areas.map((a) => (
          <Link
            key={a.id}
            to={a.to}
            aria-current={a.id === current ? "page" : undefined}
            aria-label={a.id === current ? `${a.label} (ambiente atual)` : `Entrar em: ${a.label}`}
            className={`min-w-0 break-words rounded-md px-2 py-1.5 text-center text-xs leading-tight transition-colors ${
              areas.length === 3 && a.id === "admin" ? "col-span-2 " : ""
            }${
              a.id === current
                ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                : "font-medium text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            {a.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
