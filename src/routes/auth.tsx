import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { PasswordInput } from "@/components/PasswordInput";
import { Mail, ChevronDown } from "lucide-react";
import { z } from "zod";
import { getAuthErrorMessage, isNetworkError } from "@/lib/authErrors";

// Só aceita caminho interno seguro como destino pós-login. Rejeita URL
// absoluta, "//host", "/\host", barra invertida e caracteres de controle
// (inclusive codificados), que navegadores podem resolver para outro host.
function hasUnsafePathChars(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (char === "\\" || code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return "";
  if (!value.startsWith("/") || value.startsWith("//")) return "";
  if (hasUnsafePathChars(value)) return "";
  let decoded = value;
  try {
    for (let i = 0; i < 3; i++) {
      const nextDecoded = decodeURIComponent(decoded);
      if (nextDecoded === decoded) break;
      decoded = nextDecoded;
    }
  } catch {
    return "";
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || hasUnsafePathChars(decoded)) {
    return "";
  }
  try {
    const parsed = new URL(value, "https://desabafoamigo.invalid");
    if (parsed.origin !== "https://desabafoamigo.invalid") return "";
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return "";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "";
  }
}

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Entrar — Desabafo Amigo" }] }),
  validateSearch: (s: Record<string, unknown>): { next?: string; guest?: boolean } => ({
    next: safeNextPath(s.next),
    guest: s.guest === true || s.guest === "1" || s.guest === "true",
  }),
  component: AuthPage,
});

const schema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z.string().min(6, "Mínimo de 6 caracteres").max(72),
});

// Chave e helpers para "Lembrar-me" (armazenamento local ofuscado; opt-in do usuário).
const REMEMBER_KEY = "desabafo:auth:remember";
const LAST_METHOD_KEY = "desabafo:auth:last-method";
type LastMethod = "guest" | "email";
function markLastMethod(m: LastMethod) {
  try {
    window.localStorage.setItem(LAST_METHOD_KEY, m);
  } catch {
    /* armazenamento indisponivel */
  }
}
type RememberPayload = { email: string };
function encodeRemember(v: RememberPayload): string {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(v));
    return btoa(String.fromCharCode(...bytes));
  } catch {
    return "";
  }
}
function decodeRemember(raw: string | null): RememberPayload | null {
  if (!raw) return null;
  try {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as RememberPayload;
  } catch {
    return null;
  }
}

function AuthPage() {
  const navigate = useNavigate();
  const { next, guest } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup" | "recovery" | "forgot">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [lastMethod, setLastMethod] = useState<LastMethod | null>(null);
  const guestStarted = useRef(false);
  const recoveryStarted = useRef(false);

  // Carrega credenciais salvas (se houver) — apenas no cliente.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const lm = window.localStorage.getItem(LAST_METHOD_KEY);
    if (lm === "guest" || lm === "email") setLastMethod(lm);
    const saved = decodeRemember(window.localStorage.getItem(REMEMBER_KEY));
    if (saved?.email) {
      // Remove any legacy stored password from older app versions.
      window.localStorage.setItem(REMEMBER_KEY, encodeRemember({ email: saved.email }));
      setEmail(saved.email);
      setMode("signin");
      setRemember(true);
    }
  }, []);

  // Sessão ativa não deve cair em "Criar conta"; link de recuperação abre a
  // definição de nova senha; ?guest=1 entra direto pelo fluxo de convidado.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(window.location.search);
    const authError = hashParams.get("error") ?? searchParams.get("error");
    const isRecovery =
      hashParams.get("type") === "recovery" || searchParams.get("type") === "recovery";

    if (authError) {
      // Supabase returns expired/invalid recovery links with error params.
      // Show a safe, specific message instead of silently opening signup.
      setMode("signin");
      setErr("Este link expirou ou já foi usado. Solicite um novo link de recuperação.");
      return;
    }
    if (isRecovery) {
      recoveryStarted.current = true;
      setMode("recovery");
      setEmailOpen(true);
      return;
    }

    let alive = true;
    // Depending on the Auth flow/configuration, Supabase may finish parsing
    // the recovery URL after this component mounts and emit this event
    // instead of leaving type=recovery in the hash.
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (alive && event === "PASSWORD_RECOVERY") {
        recoveryStarted.current = true;
        setMode("recovery");
        setEmailOpen(true);
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!alive || recoveryStarted.current) return;
      if (data.session) {
        const isAnonymous = data.session.user.is_anonymous === true;
        const nextNeedsAccount = !!next && (next.startsWith("/pro") || next.startsWith("/admin"));
        if (isAnonymous && nextNeedsAccount) {
          // Visitante pediu área de voluntário/admin: mostrar login em vez de
          // devolver para a rota e criar loop auth <-> pro.
          setMode("signin");
          setInfo(
            "Entre com sua conta para acessar essa área. Sua sessão de visitante continua neste aparelho.",
          );
        } else if (next) window.location.assign(next);
        else navigate({ to: "/inicio" });
      } else if (guest && !guestStarted.current) {
        guestStarted.current = true;
        void continueAsGuest();
      }
    });
    return () => {
      alive = false;
      authListener.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signInWithNetworkRetry(normalizedEmail: string, exactPassword: string) {
    const request = () =>
      supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: exactPassword,
      });

    try {
      const firstAttempt = await request();
      if (!isNetworkError(firstAttempt.error)) return firstAttempt;
    } catch (error) {
      if (!isNetworkError(error)) throw error;
    }

    // Safari on iOS can surface a transient transport failure as "Load failed".
    // Retry once only for network failures; credential and server errors are not retried.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
    return request();
  }

  async function signInAndRoute(normalizedEmail: string, exactPassword: string) {
    const { data, error } = await signInWithNetworkRetry(normalizedEmail, exactPassword);
    if (error) throw error;

    const userId = data.user?.id;
    if (!userId) throw new Error("Não foi possível iniciar a sessão.");
    markLastMethod("email");

    // Consome o redirecionamento preservado (ex.: consentimento OAuth) antes de qualquer outro destino.
    if (next) {
      window.location.assign(next);
      return;
    }

    // A autenticação já foi concluída. Uma falha temporária na consulta de papel
    // não deve desfazer o login; o fallback é sempre a área comum, nunca a área admin.
    let isAdmin = false;
    try {
      const { data: roles, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);

      if (roleError) {
        console.warn("[Auth] Login concluído; não foi possível confirmar o papel administrativo.");
      } else {
        isAdmin = (roles ?? []).some((role) => role.role === "admin");
      }
    } catch {
      console.warn("[Auth] Login concluído; consulta de papel indisponível. Usando acesso comum.");
    }

    navigate({ to: isAdmin ? "/admin" : "/inicio" });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const normalizedEmail = email.trim().toLowerCase();
    const exactPassword = password;
    if (mode === "forgot") {
      await forgotPassword();
      return;
    }
    if (!normalizedEmail) {
      setErr("Digite seu e-mail.");
      return;
    }
    if (!exactPassword) {
      setErr("Digite sua senha.");
      return;
    }
    if (mode === "recovery" && confirmPassword !== exactPassword) {
      setErr("A confirmação não confere com a nova senha. Digite a mesma senha nos dois campos.");
      return;
    }
    const parsed =
      mode === "recovery"
        ? z.object({ password: schema.shape.password }).safeParse({ password: exactPassword })
        : schema.safeParse({ email: normalizedEmail, password: exactPassword });
    if (!parsed.success) {
      setErr(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      if (mode === "recovery") {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session) {
          setMode("signin");
          setErr("Este link expirou ou já foi usado. Solicite um novo link de recuperação.");
          return;
        }
        const { error } = await supabase.auth.updateUser({ password: exactPassword });
        if (error) throw error;
        // Revoga as outras sessões (lote 6): quem tinha a senha antiga ou
        // uma sessão aberta em outro aparelho perde o acesso; esta sessão
        // (do link de recuperação) continua.
        let otherSessionsRevoked = true;
        try {
          const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
          if (signOutError) otherSessionsRevoked = false;
        } catch {
          otherSessionsRevoked = false;
        }
        // Auditoria da troca (actor = subject, visível na transparência).
        // Se o registro falhar, a senha já foi trocada: avisa sem desfazer.
        try {
          const { recordPasswordRecovery } = await import("@/lib/password-recovery.functions");
          await recordPasswordRecovery({ data: { otherSessionsRevoked } });
        } catch (auditError) {
          console.warn("[Auth] auditoria da recuperação de senha falhou", auditError);
        }
        setPassword("");
        setConfirmPassword("");
        if (!otherSessionsRevoked) {
          setMode("signin");
          setInfo(
            "Senha alterada. Não foi possível encerrar as outras sessões agora; se você não reconhece algum acesso, troque a senha novamente ou fale com o suporte.",
          );
          return;
        }
        navigate({ to: "/inicio" });
        return;
      }
      if (mode === "signup") {
        const emailRedirectTo = next
          ? `${window.location.origin}${next}`
          : `${window.location.origin}/inicio`;
        const { data: signupData, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: exactPassword,
          options: { emailRedirectTo },
        });
        if (error) {
          const lower = error.message.toLowerCase();
          if (
            lower.includes("already registered") ||
            lower.includes("user_already_exists") ||
            lower.includes("already been registered")
          ) {
            await signInAndRoute(normalizedEmail, exactPassword);
            persistRemember(normalizedEmail);
            return;
          }
        }
        if (error) throw error;
        if (!signupData.session) {
          // Conta criada mas sem sessão (confirmação de e-mail pendente):
          // não navegar para /inicio, senão o guard criaria um convidado e
          // mascararia que a conta ainda não está ativa.
          persistRemember(normalizedEmail);
          setMode("signin");
          setInfo(
            "Conta criada. Confirme seu e-mail pelo link que enviamos e depois entre aqui com sua senha.",
          );
          return;
        }
      } else {
        await signInAndRoute(normalizedEmail, exactPassword);
        persistRemember(normalizedEmail);
        return;
      }
      persistRemember(normalizedEmail);
      markLastMethod("email");
      if (next) {
        window.location.assign(next);
        return;
      }
      navigate({ to: "/inicio" });
    } catch (e) {
      const raw = e instanceof Error ? e.message : "Erro";
      const lower = raw.toLowerCase();
      if (
        lower.includes("already registered") ||
        lower.includes("user_already_exists") ||
        lower.includes("already been registered")
      ) {
        setMode("signin");
        setErr(
          "Este e-mail já tem cadastro. Tentei entrar com a senha digitada, mas ela não conferiu.",
        );
      } else if (lower.includes("invalid login") || lower.includes("invalid_credentials")) {
        setErr("E-mail ou senha incorretos.");
      } else if (lower.includes("email not confirmed")) {
        setErr("Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.");
      } else if (lower.includes("rate limit") || lower.includes("over_email_send_rate_limit")) {
        setErr("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
      } else {
        setErr(
          getAuthErrorMessage(e, typeof navigator !== "undefined" ? navigator.onLine : undefined),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function continueAsGuest() {
    setErr("");
    setGuestLoading(true);
    try {
      const request = () => supabase.auth.signInAnonymously();
      let result: Awaited<ReturnType<typeof request>>;
      try {
        result = await request();
      } catch (cause) {
        if (!isNetworkError(cause)) throw cause;
        await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
        result = await request();
      }
      if (isNetworkError(result.error)) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
        result = await request();
      }
      const { data, error } = result;
      if (error) throw error;
      if (!data.user) throw new Error("Não foi possível iniciar sua sessão de convidado.");
      markLastMethod("guest");
      if (next) {
        window.location.assign(next);
        return;
      }
      navigate({ to: "/inicio" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      const lower = message.toLowerCase();
      if (
        lower.includes("anonymous") ||
        lower.includes("disabled") ||
        lower.includes("not enabled")
      ) {
        setErr(
          "O acesso como convidado ainda precisa ser ativado nas configurações de autenticação do Supabase. Tente novamente mais tarde.",
        );
      } else {
        setErr(
          getAuthErrorMessage(e, typeof navigator !== "undefined" ? navigator.onLine : undefined),
        );
      }
    } finally {
      setGuestLoading(false);
    }
  }

  async function forgotPassword() {
    setErr("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!z.string().email().safeParse(normalizedEmail).success) {
      setErr("Digite um e-mail válido para receber o link de recuperação.");
      return;
    }
    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/auth`,
      });
      if (error) throw error;
      setInfo(
        "Se este e-mail tiver conta, enviamos um link para você criar uma nova senha. Confira sua caixa de entrada.",
      );
    } catch (e) {
      setErr(
        getAuthErrorMessage(e, typeof navigator !== "undefined" ? navigator.onLine : undefined),
      );
    } finally {
      setResetLoading(false);
    }
  }

  function persistRemember(mail: string) {
    if (typeof window === "undefined") return;
    if (remember) {
      window.localStorage.setItem(REMEMBER_KEY, encodeRemember({ email: mail }));
    } else {
      window.localStorage.removeItem(REMEMBER_KEY);
    }
  }

  const showForm = emailOpen || mode === "recovery" || mode === "forgot";
  const lastBadge = (
    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
      Usado da última vez
    </span>
  );
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:justify-center sm:py-10">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-2"
          aria-label="Desabafo Amigo — página inicial"
        >
          <Logo size={28} decorative />
          <span className="text-sm font-semibold text-primary">Desabafo Amigo</span>
        </Link>
        <Link to="/" className="text-sm font-medium text-primary hover:underline">
          Voltar
        </Link>
      </div>

      <div className="mt-8 flex flex-col items-center text-center sm:mt-6">
        <Logo size={112} decorative priority className="size-28" />
        <h1 id="auth-title" className="mt-5 text-2xl font-bold text-primary">
          {mode === "recovery"
            ? "Nova senha"
            : mode === "forgot"
              ? "Recuperar senha"
              : "Desabafe sem se identificar"}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          {mode === "recovery"
            ? "Escolha uma nova senha para a sua conta."
            : mode === "forgot"
              ? "Digite seu e-mail. Se houver uma conta, enviaremos um link para criar uma nova senha."
              : "Entre como convidado com um apelido automático, sem e-mail e sem senha."}
        </p>
      </div>

      <div className="mt-8">
        {info && !showForm && (
          <p role="status" aria-live="polite" className="mb-3 text-sm text-emerald-600">
            {info}
          </p>
        )}
        {err && !showForm && (
          <p role="alert" aria-live="polite" className="mb-3 text-sm text-destructive">
            {err}
          </p>
        )}

        {mode !== "recovery" && mode !== "forgot" && (
          <>
            <button
              type="button"
              onClick={continueAsGuest}
              disabled={guestLoading || loading}
              className="btn-primary flex min-h-12 w-full items-center justify-center"
            >
              {guestLoading ? "Preparando seu acesso..." : "Entrar como convidado"}
              {lastMethod === "guest" && lastBadge}
            </button>
            <button
              type="button"
              aria-expanded={showForm}
              onClick={() => {
                setEmailOpen(!emailOpen);
                if (!emailOpen && mode === "signup") setMode("signin");
              }}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground transition hover:bg-brand-soft"
            >
              <Mail className="size-4" /> Continuar com e-mail
              {lastMethod === "email" && lastBadge}
              <ChevronDown
                className={`size-4 transition-transform ${showForm ? "rotate-180" : ""}`}
              />
            </button>
          </>
        )}

        {showForm && (
          <form
            onSubmit={submit}
            noValidate
            aria-labelledby="auth-title"
            className="mt-4 space-y-3"
          >
            {mode !== "recovery" && (
              <Input
                label="E-mail"
                type="email"
                name="email"
                autoComplete="username"
                value={email}
                onChange={setEmail}
                placeholder="voce@email.com"
                required
              />
            )}
            {mode !== "forgot" && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  {mode === "recovery" ? "Nova senha" : "Senha"}
                </span>
                <PasswordInput
                  id="auth-password"
                  name="password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Digite sua senha"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                />
                {mode !== "signin" && (
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    Mínimo de 6 caracteres.
                  </span>
                )}
              </label>
            )}
            {mode === "recovery" && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  Confirmar nova senha
                </span>
                <PasswordInput
                  id="auth-confirm-password"
                  name="confirm-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Digite a nova senha novamente"
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            {mode === "signin" && (
              <button
                type="button"
                onClick={() => {
                  setErr("");
                  setInfo("");
                  setMode("forgot");
                }}
                className="text-xs font-medium text-primary hover:underline"
              >
                Esqueci minha senha
              </button>
            )}
            {(mode === "signin" || mode === "signup") && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  name="remember"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="size-4 shrink-0 accent-[hsl(var(--primary))]"
                />
                Lembrar meu e-mail neste aparelho (a senha nunca é salva)
              </label>
            )}
            {info && (
              <p role="status" aria-live="polite" className="text-sm text-emerald-600">
                {info}
              </p>
            )}
            {err && (
              <p role="alert" aria-live="polite" className="text-sm text-destructive">
                {err}
              </p>
            )}
            <button
              disabled={loading || resetLoading}
              type="submit"
              className="btn-primary min-h-12 w-full"
            >
              {loading || resetLoading
                ? "Enviando..."
                : mode === "forgot"
                  ? "Enviar link de recuperação"
                  : mode === "signup"
                    ? "Criar conta"
                    : mode === "recovery"
                      ? "Salvar nova senha"
                      : "Entrar"}
            </button>
            {mode !== "recovery" && (
              <button
                type="button"
                onClick={() => {
                  setErr("");
                  setInfo("");
                  setMode(mode === "signup" || mode === "forgot" ? "signin" : "signup");
                }}
                className="w-full text-center text-sm text-muted-foreground hover:text-primary"
              >
                {mode === "signup"
                  ? "Já tenho conta"
                  : mode === "forgot"
                    ? "Voltar para entrar"
                    : "Ainda não tenho conta — criar conta"}
              </button>
            )}
          </form>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Quer ser voluntário(a)?{" "}
          <Link to="/pro/cadastro" className="font-medium text-primary hover:underline">
            Cadastre-se aqui
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Ao continuar, você concorda com a nossa{" "}
          <Link to="/privacidade" className="text-primary hover:underline">
            Política de Privacidade
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

function Input({
  label,
  name,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  required,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        id={`auth-${name}`}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required={required}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/40"
      />
    </label>
  );
}
