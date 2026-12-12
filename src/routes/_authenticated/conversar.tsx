import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { enqueueMe, cancelMyQueue, volunteerAvailability } from "@/lib/queue.functions";
import { withPendingDatabaseTypes } from "@/lib/pending-database-types";
import { Loader2, HeartHandshake, X, Pencil } from "lucide-react";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";
import { BreathingButton } from "@/components/BreathingExercise";
import { libraryMediaUrl } from "@/lib/library";
import { TriageBot } from "@/components/TriageBot";

export const Route = createFileRoute("/_authenticated/conversar")({
  component: Instant,
});

function Instant() {
  const navigate = useNavigate();
  const enqueue = useServerFn(enqueueMe);
  const cancel = useServerFn(cancelMyQueue);
  const checkAvailability = useServerFn(volunteerAvailability);
  const [available, setAvailable] = useState<number | null>(null);
  const [availabilityError, setAvailabilityError] = useState<boolean>(false);
  const [mode, setMode] = useState<"choose" | "triage" | "manual">("choose");
  const [topic, setTopic] = useState("");
  const [queueId, setQueueId] = useState<string | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    let alive = true;
    const refreshAvailability = () =>
      void checkAvailability()
        .then((r) => {
          if (!alive) return;
          setAvailable(r.available);
          setAvailabilityError(false);
        })
        .catch(() => alive && setAvailabilityError(true));
    refreshAvailability();
    const availabilityTimer = setInterval(refreshAvailability, 30000);
    void supabase.rpc("my_queue_position").then(({ data }) => {
      const row = data?.[0];
      if (alive && row?.in_queue && row.queue_id) {
        setQueueId(row.queue_id);
        setPosition(row.queue_position ?? null);
      }
    });
    return () => {
      alive = false;
      clearInterval(availabilityTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!queueId) return;
    const ch = supabase
      .channel(`q-${queueId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "queue", filter: `id=eq.${queueId}` },
        async (p) => {
          const row = p.new as { status: string; conversation_id: string | null };
          if (row.status === "matched" && row.conversation_id) {
            const { data: conv } = await supabase
              .from("conversations")
              .select("appointment_id")
              .eq("id", row.conversation_id)
              .maybeSingle();
            if (conv?.appointment_id)
              navigate({ to: "/consulta/$id", params: { id: conv.appointment_id } });
          }
        },
      )
      .subscribe();
    channelRef.current = ch;
    let checking = false;
    const refreshQueue = async () => {
      if (checking) return;
      checking = true;
      try {
        const { data: current, error } = await supabase
          .from("queue")
          .select("status, conversation_id")
          .eq("id", queueId)
          .maybeSingle();
        if (error || !current) return;
        if (current.status === "matched" && current.conversation_id) {
          const { data: conv } = await supabase
            .from("conversations")
            .select("appointment_id")
            .eq("id", current.conversation_id)
            .maybeSingle();
          if (conv?.appointment_id)
            navigate({ to: "/consulta/$id", params: { id: conv.appointment_id } });
          return;
        }
        if (current.status === "cancelled" || current.status === "expired") {
          setQueueId(null);
          setPosition(null);
          setErr(
            current.status === "expired"
              ? "Sua espera expirou por inatividade. Entre novamente se ainda quiser conversar."
              : "A entrada na fila foi cancelada. Você pode tentar novamente.",
          );
          return;
        }
        await withPendingDatabaseTypes(supabase).rpc("touch_my_queue", { _queue_id: queueId });
        const { data } = await supabase.rpc("my_queue_position");
        const row = data?.[0];
        setPosition(row?.in_queue ? (row.queue_position ?? null) : null);
        if (!row?.in_queue) setQueueId(null);
      } finally {
        checking = false;
      }
    };
    void refreshQueue();
    const t = setInterval(() => void refreshQueue(), 5000);
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
      clearInterval(t);
    };
  }, [queueId, navigate]);

  async function start(finalTopic?: string, urgency: "low" | "medium" | "high" = "low") {
    setErr("");
    setBusy(true);
    try {
      const t = (finalTopic ?? topic).trim() || "Preciso conversar";
      const preferredLang =
        typeof navigator !== "undefined" ? navigator.language || "pt-BR" : "pt-BR";
      const { queueId: id } = await enqueue({
        data: { topic: t.slice(0, 500), urgency, preferredLang },
      });
      setQueueId(id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    if (!queueId) return;
    setErr("");
    try {
      await cancel({ data: { queueId } });
      setQueueId(null);
      setPosition(null);
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : "Não foi possível sair da fila agora. Tente novamente.",
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl p-3 sm:p-6">
      <div className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
        <div className="mb-4 flex min-w-0 items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-brand-soft text-primary">
            <HeartHandshake className="size-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-primary">Falar com pessoa</h1>
            <p className="break-words text-xs text-muted-foreground">
              Você entra na fila e aguarda um voluntário aceitar. O tempo depende de quem estiver
              disponível; não prometemos um horário.
            </p>
          </div>
        </div>

        <div
          className="mb-4 rounded-xl border border-border bg-brand-soft/40 p-4 text-sm"
          role="status"
        >
          {availabilityError ? (
            <p>
              <strong>Não conseguimos confirmar se há voluntário disponível agora.</strong> Você
              pode entrar na fila mesmo assim; o aceite depende de quem estiver online.
            </p>
          ) : available === null ? (
            <p>Confirmando se há voluntário disponível agora…</p>
          ) : available > 0 ? (
            <p>
              <strong>
                {available} {available === 1 ? "voluntário disponível" : "voluntários disponíveis"}{" "}
                agora.
              </strong>{" "}
              Ainda assim, o aceite depende da pessoa e da fila.
            </p>
          ) : (
            <p>
              <strong>Nenhum voluntário disponível neste momento.</strong> Entrar na fila agora não
              chama ninguém na hora: você aguarda até um voluntário ficar online e aceitar, e a
              espera pode ser longa. Enquanto isso, a Ella e os áudios estão aqui.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to="/ia"
              className="rounded-full border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary"
            >
              Conversar com a Ella
            </Link>
            <Link
              to="/relaxar"
              search={{ momento: "ansiedade" }}
              className="rounded-full border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary"
            >
              Ouvir áudio para ansiedade
            </Link>
          </div>
        </div>

        {!queueId ? (
          mode === "choose" ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => void start()}
                disabled={busy}
                className="btn-primary w-full whitespace-normal text-center"
              >
                {busy
                  ? "Entrando na fila..."
                  : available === 0
                    ? "Entrar na fila e aguardar"
                    : "Entrar na fila agora"}
              </button>
              {err && <p className="text-sm text-destructive">{err}</p>}
              <p className="text-center text-xs text-muted-foreground">
                Se quiser, conte um pouco antes. Isso é opcional:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => setMode("triage")}
                  className="group rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-2 text-primary">
                    <img
                      src={ellaAvatarUrl}
                      alt=""
                      className={`size-6 shrink-0 ${ellaAvatarClassName}`}
                    />
                    <p className="text-sm font-semibold">Organizar com a Ella</p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Algumas perguntas curtas para resumir o que você quer contar ao voluntário.
                  </p>
                </button>
                <button
                  onClick={() => setMode("manual")}
                  className="group rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-2 text-foreground">
                    <Pencil className="size-5" />
                    <p className="text-sm font-semibold">Escrever eu mesmo(a)</p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Descreva com suas palavras, só se quiser.
                  </p>
                </button>
              </div>
            </div>
          ) : mode === "triage" ? (
            <TriageBot
              onReady={({ topic: t, urgency }) => {
                setTopic(t);
                void start(t, urgency);
              }}
              onSkip={() => setMode("manual")}
            />
          ) : (
            <>
              <label className="text-xs font-medium text-muted-foreground">
                O que gostaria de conversar? (opcional)
              </label>
              <textarea
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Ex: estou ansioso, não consigo dormir..."
                className="mt-1 w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm outline-none focus:border-primary"
              />
              {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => setMode("choose")}
                  className="rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
                >
                  Voltar
                </button>
                <button
                  onClick={() => void start()}
                  disabled={busy}
                  className="btn-primary min-w-0 flex-1 whitespace-normal text-center"
                >
                  {busy ? "Entrando na fila..." : "Entrar na fila e começar"}
                </button>
              </div>
            </>
          )
        ) : (
          <div className="py-6 text-center">
            <Loader2 className="mx-auto size-8 animate-spin text-primary" aria-hidden />
            <p className="mt-4 text-lg font-semibold text-foreground">
              Aguardando um(a) voluntário(a)…
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {position ? `Você é o ${position}º na fila.` : "Sua posição está sendo atualizada."}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Quando um voluntário aceitar, a conversa abre automaticamente. Você pode sair da fila
              quando quiser.
            </p>

            <div className="mx-auto mt-6 max-w-sm rounded-xl border border-border bg-background p-4 text-left">
              <p className="text-sm font-semibold text-foreground">Enquanto espera, respire</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Uma pausa curta ajuda a organizar o que você quer contar. Toque para começar.
              </p>
              <div className="mt-3">
                <BreathingButton />
              </div>
              <WaitingAudio />
            </div>

            <button
              onClick={stop}
              className="mt-6 inline-flex min-h-11 items-center gap-1 rounded-full bg-secondary px-4 py-2 text-sm hover:bg-muted"
            >
              <X className="size-4" aria-hidden /> Sair da fila
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function WaitingAudio() {
  const [track, setTrack] = useState<{ title: string; url: string } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("library_audios")
        .select("title, audio_url, duration_seconds")
        .eq("published", true)
        .order("duration_seconds", { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      if (!alive || !data) return;
      const url = await libraryMediaUrl(data.audio_url);
      if (alive && url) setTrack({ title: data.title, url });
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!track) return null;
  return (
    <div className="mt-4">
      <p className="text-xs text-muted-foreground">
        Ou ouça um áudio curto aqui mesmo, sem sair da fila:{" "}
        <span className="font-medium text-foreground">{track.title}</span>
      </p>
      <audio controls preload="none" src={track.url} className="mt-2 w-full" />
    </div>
  );
}
