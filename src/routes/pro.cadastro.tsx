import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { PasswordInput } from "@/components/PasswordInput";
import { z } from "zod";
import { getAuthErrorMessage } from "@/lib/authErrors";

export const Route = createFileRoute("/pro/cadastro")({
  head: () => ({ meta: [{ title: "Cadastro de voluntário(a) — Desabafo Amigo" }] }),
  component: ProSignup,
});

const schema = z.object({
  full_name: z
    .string()
    .trim()
    .min(3, "Digite seu nome completo (pelo menos 3 caracteres).")
    .max(120, "Nome muito longo."),
  email: z.string().trim().email("Digite um e-mail válido.").max(255, "E-mail muito longo."),
  password: z
    .string()
    .min(6, "Use uma senha com pelo menos 6 caracteres.")
    .max(128, "Senha muito longa."),
  specialty: z
    .string()
    .trim()
    .min(2, "Informe sua especialidade ou área.")
    .max(80, "Especialidade muito longa."),
  bio: z
    .string()
    .trim()
    .min(20, "Escreva uma biografia com pelo menos 20 caracteres.")
    .max(600, "Biografia muito longa (máximo de 600 caracteres)."),
  credentials: z
    .string()
    .trim()
    .min(3, "Informe sua formação ou experiência.")
    .max(200, "Formação muito longa."),
  motivation: z
    .string()
    .trim()
    .min(10, "Conte por que quer participar (pelo menos 10 caracteres).")
    .max(600, "Texto muito longo (máximo de 600 caracteres)."),
});

function ProSignup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    specialty: "",
    bio: "",
    credentials: "",
    motivation: "",
  });

  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const [okMessage, setOkMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setErr(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const { data: signup, error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          emailRedirectTo: `${window.location.origin}/pro`,
          data: {
            display_name: form.full_name,
            volunteer_application: {
              full_name: form.full_name,
              email: form.email,
              specialty: form.specialty,
              bio: form.bio,
              credentials: form.credentials,
              motivation: form.motivation,
            },
          },
        },
      });
      if (error) throw error;
      const userId = signup.user?.id;
      if (!userId) throw new Error("Não foi possível criar a conta");

      const { error: vErr } = await supabase.from("volunteers").insert({
        user_id: userId,
        display_alias: form.full_name,
        full_name: form.full_name,
        email: form.email,
        specialty: form.specialty,
        bio: form.bio,
        credentials: form.credentials,
        motivation: form.motivation,
        approval_status: "pending",
      });

      // Without a session (e-mail confirmation pending) RLS blocks the insert;
      // the application stays in auth metadata and is completed on first login.
      if (vErr && signup.session) throw vErr;
      setOkMessage(
        signup.session
          ? "Sua inscrição foi enviada para análise. Acompanhe o resultado entrando no app; não prometemos aviso por e-mail de aprovação."
          : "Conta criada. Confirme seu e-mail pelo link enviado e entre no app para concluir o registro da inscrição; depois a equipe analisa.",
      );
      setOk(true);
      setTimeout(() => navigate({ to: "/auth" }), 3000);
    } catch (e) {
      setErr(
        getAuthErrorMessage(e, typeof navigator !== "undefined" ? navigator.onLine : undefined),
      );
    } finally {
      setBusy(false);
    }
  }

  if (ok) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-brand-soft px-4">
        <div className="max-w-md rounded-3xl bg-card p-8 text-center shadow-[var(--shadow-calm)]">
          <h1 className="text-xl font-semibold text-primary">Cadastro enviado</h1>
          <p className="mt-2 text-sm text-muted-foreground">{okMessage}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-brand-soft px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-3xl bg-card p-8 shadow-[var(--shadow-calm)]">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2"
            aria-label="Desabafo Amigo — página inicial"
          >
            <Logo size={28} decorative />
            <span className="truncate text-sm font-semibold text-primary">Desabafo Amigo</span>
          </Link>
          <Link to="/" className="shrink-0 text-sm font-medium text-primary hover:underline">
            ← Voltar ao início
          </Link>
        </div>
        <h1 className="text-2xl font-bold text-primary">Cadastro de voluntário(a)</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Após envio, um administrador irá revisar e aprovar seu cadastro. Só então você aparecerá
          para quem busca escuta.
        </p>

        <form onSubmit={submit} noValidate className="mt-6 grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo">
            <input
              value={form.full_name}
              onChange={(e) => set("full_name", e.target.value)}
              className="inp"
            />
          </Field>
          <Field label="E-mail">
            <input
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              className="inp"
            />
          </Field>
          <Field label="Senha">
            <PasswordInput
              value={form.password}
              onChange={(v: string) => set("password", v)}
              autoComplete="new-password"
              className="inp pr-10"
            />
          </Field>
          <Field label="Especialidade / área">
            <input
              placeholder="Ex.: Escuta ativa, apoio emocional"
              value={form.specialty}
              onChange={(e) => set("specialty", e.target.value)}
              className="inp"
            />
          </Field>
          <Field label="Formação / experiência" full>
            <input
              value={form.credentials}
              onChange={(e) => set("credentials", e.target.value)}
              className="inp"
            />
          </Field>
          <Field label="Biografia (visível para quem busca escuta)" full>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => set("bio", e.target.value)}
              className="inp"
            />
          </Field>
          <Field label="Por que quer participar?" full>
            <textarea
              rows={3}
              value={form.motivation}
              onChange={(e) => set("motivation", e.target.value)}
              className="inp"
            />
          </Field>

          {err && (
            <p role="alert" className="col-span-full text-sm text-destructive">
              {err}
            </p>
          )}
          <button disabled={busy} type="submit" className="btn-primary col-span-full">
            {busy ? "Enviando..." : "Enviar cadastro"}
          </button>
        </form>
      </div>
    </main>
  );
}

function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
