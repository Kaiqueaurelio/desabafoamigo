import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { matchQueueEntry } from "@/lib/queue.functions";
import { Users, Clock } from "lucide-react";
import { avatarUrl } from "@/lib/avatar";
import { QueueNotifier } from "@/components/QueueNotifier";
import { QueueSkeleton } from "@/components/QueueSkeleton";
import { WellbeingCard } from "@/components/WellbeingCard";
import { registerConversationStart } from "@/lib/volunteerWellbeing";
import { VolunteerAvailability } from "@/components/VolunteerAvailability";
import { setOwnVolunteerStatus, type VolunteerStatus } from "@/lib/volunteerAvailability";
import { ensureProAal2 } from "@/lib/proGuard";

export const Route = createFileRoute("/_authenticated/pro/fila")({
  beforeLoad: async ({ context }) => {
    if (!context.isPro) throw redirect({ to: "/inicio" });
    await ensureProAal2();
  },
  component: Fila,
});

type Row = {
  id: string;
  user_id: string;
  topic: string | null;
  created_at: string;
  urgency?: "low" | "medium" | "high";
  preferred_lang?: string;
  alias?: string;
  summary?: string;
};

const URG_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

function Fila() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [showPause, setShowPause] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [availability, setAvailability] = useState<VolunteerStatus | null>(null);
  const match = useServerFn(matchQueueEntry);
  const navigate = useNavigate();

  async function load() {
    const { data, error } = await supabase
      .from("queue")
      .select("id, user_id, topic, created_at, urgency, preferred_lang")
      .eq("status", "waiting")
      .order("created_at");
    if (error) {
      setLoadError("Não foi possível carregar a fila. Tente novamente.");
      setLoading(false);
      return;
    }
    setLoadError("");
    const list = (data ?? []) as Row[];
    // Reorder: urgency desc, then age asc
    list.sort((a, b) => {
      const ua = URG_ORDER[a.urgency ?? "low"] ?? 2;
      const ub = URG_ORDER[b.urgency ?? "low"] ?? 2;
      if (ua !== ub) return ua - ub;
      return +new Date(a.created_at) - +new Date(b.created_at);
    });
    if (list.length) {
      const ids = list.map((r) => r.user_id);
      const { data: profs } = await supabase
        .from("profiles")
        .select("user_id, display_name")
        .in("user_id", ids);
      const { data: sums } = await supabase
        .from("user_summaries")
        .select("user_id, summary")
        .in("user_id", ids);
      const pm = new Map((profs ?? []).map((p) => [p.user_id, p.display_name ?? "Anônimo"]));
      const sm = new Map((sums ?? []).map((s) => [s.user_id, s.summary]));
      list.forEach((r) => {
        r.alias = pm.get(r.user_id) ?? "Anônimo";
        r.summary = sm.get(r.user_id) ?? "";
      });
    }
    setRows(list);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const poll = window.setInterval(() => void load(), 10000);
    const ch = supabase
      .channel("queue-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "queue" }, () => load())
      .subscribe();
    return () => {
      window.clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, []);

  async function accept(id: string) {
    setBusy(id);
    try {
      const { appointmentId } = await match({ data: { queueId: id } });
      await setOwnVolunteerStatus("busy").catch(() => undefined);
      if (registerConversationStart()) setShowPause(true);
      navigate({ to: "/consulta/$id", params: { id: appointmentId } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl p-3 sm:p-6">
      <div className="mb-6 flex min-w-0 flex-wrap items-center gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-brand-soft text-primary">
          <Users className="size-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-foreground">Fila de voluntários</h1>
          <p className="text-sm text-muted-foreground">
            Quem está esperando agora, por urgência e tempo de espera.
          </p>
        </div>
        <QueueNotifier count={rows.length} />
      </div>

      <VolunteerAvailability onStatus={setAvailability} />

      <WellbeingCard visible={showPause} onClose={() => setShowPause(false)} />

      {loading ? (
        <QueueSkeleton rows={3} />
      ) : loadError ? (
        <div
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center text-sm"
          role="alert"
        >
          <p>{loadError}</p>
          <button
            className="btn-primary mt-3 text-sm"
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Tentar novamente
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          {availability === "available"
            ? "Ninguém esperando agora. Obrigado por estar disponível."
            : "Ninguém esperando agora. Você está indisponível no momento — marque-se como disponível quando puder atender."}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex min-w-0 flex-wrap items-start gap-3">
                <img
                  src={avatarUrl(r.alias || r.user_id, 96)}
                  alt=""
                  className="size-12 shrink-0 rounded-full ring-2 ring-brand-soft"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">{r.alias}</p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="size-3" /> aguarda{" "}
                      {Math.max(1, Math.round((Date.now() - +new Date(r.created_at)) / 60000))} min
                    </span>
                    {r.urgency === "high" && (
                      <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                        Urgência alta
                      </span>
                    )}
                    {r.urgency === "medium" && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Média
                      </span>
                    )}
                    {r.preferred_lang && r.preferred_lang !== "pt-BR" && (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                        {r.preferred_lang}
                      </span>
                    )}
                    {r.summary && (
                      <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-medium text-primary">
                        Retornante
                      </span>
                    )}
                  </div>
                  {r.topic && (
                    <p className="mt-1 line-clamp-2 text-sm text-foreground/80">"{r.topic}"</p>
                  )}
                  {r.summary && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Contexto anterior:</span>{" "}
                      {r.summary}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => accept(r.id)}
                  disabled={busy === r.id || availability !== "available"}
                  title={
                    availability !== "available"
                      ? "Marque-se como disponível para atender"
                      : undefined
                  }
                  className="btn-primary shrink-0 whitespace-normal text-center text-sm"
                >
                  {busy === r.id
                    ? "Abrindo..."
                    : availability !== "available"
                      ? "Indisponível"
                      : "Atender"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
