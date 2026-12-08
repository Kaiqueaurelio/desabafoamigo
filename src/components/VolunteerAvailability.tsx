import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { setOwnVolunteerStatus, type VolunteerStatus } from "@/lib/volunteerAvailability";

const OPTIONS: Array<{ value: VolunteerStatus; label: string; detail: string }> = [
  {
    value: "available",
    label: "Disponível",
    detail: "Você aparece como disponível para atender.",
  },
  {
    value: "busy",
    label: "Ocupado(a)",
    detail: "Você continua visível, mas não como disponível agora.",
  },
  {
    value: "offline",
    label: "Offline",
    detail: "Você não aparece como disponível para atendimento.",
  },
];

export function VolunteerAvailability() {
  const [status, setStatus] = useState<VolunteerStatus | null>(null);
  const [saving, setSaving] = useState<VolunteerStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data, error } = await supabase
        .from("volunteers")
        .select("status")
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (!cancelled && !error && data) setStatus(data.status);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function choose(next: VolunteerStatus) {
    if (saving || next === status) return;
    const previous = status;
    setStatus(next);
    setSaving(next);
    try {
      await setOwnVolunteerStatus(next);
      toast.success(
        next === "available"
          ? "Você está disponível para atender."
          : next === "busy"
            ? "Status atualizado para ocupado(a)."
            : "Você ficou offline.",
      );
    } catch (error) {
      setStatus(previous);
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o status.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section
      className="mb-6 rounded-2xl border border-border bg-card p-4"
      aria-label="Disponibilidade"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Sua disponibilidade</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Atualize ao entrar ou sair do plantão para a fila refletir a realidade.
          </p>
        </div>
        <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-primary">
          {status ? OPTIONS.find((option) => option.value === status)?.label : "Carregando…"}
        </span>
      </div>

      <div
        className="mt-4 grid gap-2 sm:grid-cols-3"
        role="group"
        aria-label="Escolher disponibilidade"
      >
        {OPTIONS.map((option) => {
          const selected = status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => choose(option.value)}
              disabled={!status || saving !== null}
              aria-pressed={selected}
              className={`rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                selected
                  ? "border-primary bg-brand-soft"
                  : "border-border bg-background hover:border-primary/40"
              }`}
            >
              <span className="block text-sm font-semibold text-foreground">
                {saving === option.value ? "Salvando…" : option.label}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.detail}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
