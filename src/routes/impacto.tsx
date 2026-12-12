import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withPendingDatabaseTypes } from "@/lib/pending-database-types";
import { PublicPageHeader } from "@/components/PublicPageHeader";

export const Route = createFileRoute("/impacto")({
  component: ImpactoPage,
  head: () => ({
    meta: [
      { title: "Impacto — Desabafo Amigo" },
      {
        name: "description",
        content:
          "Números públicos e anonimizados do Desabafo Amigo: conversas realizadas, voluntários ativos e humores compartilhados.",
      },
      { property: "og:title", content: "Impacto — Desabafo Amigo" },
      { property: "og:url", content: "https://desabafoamigo.lovable.app/impacto" },
    ],
    links: [{ rel: "canonical", href: "https://desabafoamigo.lovable.app/impacto" }],
  }),
});

function ImpactoPage() {
  const [nums, setNums] = useState<{
    conversas: number;
    voluntarios: number;
    humor: number;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      const [c, v, m] = await Promise.all([
        supabase.from("appointments").select("id", { count: "exact", head: true }),
        withPendingDatabaseTypes(supabase)
          .from("volunteer_public_profiles")
          .select("user_id", { count: "exact", head: true }),
        supabase.from("mood_entries").select("id", { count: "exact", head: true }),
      ]);
      if (c.error || v.error || m.error || c.count == null || v.count == null || m.count == null) {
        setFailed(true);
        return;
      }
      setNums({ conversas: c.count, voluntarios: v.count, humor: m.count });
    })().catch(() => setFailed(true));
  }, []);

  const hasNumbers =
    nums !== null && (nums.conversas > 0 || nums.voluntarios > 0 || nums.humor > 0);

  return (
    <main id="conteudo" className="mx-auto max-w-4xl px-4 py-16">
      <PublicPageHeader className="mb-8" />

      <h1 className="text-4xl font-bold text-primary">Impacto em números</h1>
      <p className="mt-3 max-w-2xl text-foreground/80">
        Nada aqui identifica nenhuma pessoa. São contagens agregadas do banco de dados do app.
      </p>

      {nums === null && !failed ? (
        <p className="mt-8 text-sm text-muted-foreground">Carregando números…</p>
      ) : failed || !hasNumbers ? (
        <div className="mt-8 rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-lg font-semibold text-foreground">Ainda estamos começando</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {failed
              ? "Não conseguimos carregar os números agora. Preferimos não mostrar contadores que não podemos confirmar."
              : "Ainda não há números públicos para mostrar. Quando houver, eles aparecem aqui — sem zeros enfeitando a página."}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <Kpi valor={nums.conversas} label="atendimentos registrados" />
            <Kpi valor={nums.voluntarios} label="voluntários aprovados" />
            <Kpi valor={nums.humor} label="registros de humor" />
          </div>
          <p className="mt-10 rounded-2xl bg-brand-soft p-5 text-sm text-muted-foreground">
            Definições: atendimentos registrados são registros de atendimento no banco; voluntários
            aprovados são perfis públicos aprovados; registros de humor são registros salvos.
            Contagens agregadas, sem identificar nenhuma pessoa. Atualizado ao abrir esta página.
          </p>
        </>
      )}
    </main>
  );
}

function Kpi({ valor, label }: { valor: number; label: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 text-center">
      <p className="text-4xl font-bold text-primary">{valor.toLocaleString("pt-BR")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
