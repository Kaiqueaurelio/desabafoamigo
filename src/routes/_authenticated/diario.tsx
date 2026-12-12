import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NotebookPen, Trash2 } from "lucide-react";
import { todaysPrompt } from "@/lib/journalPrompts";
import {
  enqueueMoodEntry,
  readPendingMoodEntries,
  removePendingMoodEntry,
  syncPendingMoodEntries,
} from "@/lib/offlineMoodQueue";

export const Route = createFileRoute("/_authenticated/diario")({
  component: Diario,
});

type Entry = {
  id: string;
  mood: number;
  note: string | null;
  created_at: string;
  pending?: boolean;
};
const EMOJIS = ["", "😢", "😕", "😐", "🙂", "😊"];
const MOODS = [
  { value: 1, emoji: "😢", label: "Muito mal" },
  { value: 2, emoji: "😕", label: "Mal" },
  { value: 3, emoji: "😐", label: "Neutro" },
  { value: 4, emoji: "🙂", label: "Bem" },
  { value: 5, emoji: "😊", label: "Muito bem" },
] as const;

function Diario() {
  const [me, setMe] = useState<string>("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [confirmMoodOnly, setConfirmMoodOnly] = useState(false);
  const prompt = useMemo(() => todaysPrompt(), []);

  async function load(userId: string) {
    const pending = readPendingMoodEntries(userId).map((entry) => ({ ...entry, pending: true }));
    const { data, error: loadErr } = await supabase
      .from("mood_entries")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(60);
    if (loadErr) {
      // Erro de carga visível; registros pendentes deste aparelho continuam à vista.
      setLoadError(
        "Não foi possível carregar seus registros agora. Os que estão neste aparelho continuam abaixo; tente novamente quando a internet voltar.",
      );
      setEntries(pending.sort((a, b) => b.created_at.localeCompare(a.created_at)));
      return;
    }
    setLoadError("");
    const synced = (data ?? []) as Entry[];
    const syncedIds = new Set(synced.map((entry) => entry.id));
    setEntries(
      [...pending.filter((entry) => !syncedIds.has(entry.id)), ...synced].sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      ),
    );
  }

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const u = { user: sessionData.session?.user ?? null };
      if (!u.user) {
        setLoadError(
          "Não foi possível identificar sua sessão. Entre novamente para ver seu diário.",
        );
        return;
      }
      setMe(u.user.id);
      await syncPendingMoodEntries(u.user.id);
      await load(u.user.id);
    })();
  }, []);

  async function persist(note: string) {
    if (!me || saving) return;
    if (mood === null) {
      setError("Escolha como você está agora antes de guardar.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    const savedMood = MOODS.find((option) => option.value === mood)?.label ?? "humor";
    let entry;
    try {
      entry = enqueueMoodEntry({ userId: me, mood, note });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
      setSaving(false);
      return;
    }
    await syncPendingMoodEntries(me);
    const stillPending = readPendingMoodEntries(me).some((item) => item.id === entry.id);
    setText("");
    setMood(null);
    setConfirmMoodOnly(false);
    setNotice(
      stillPending
        ? `Registro com humor “${savedMood}” guardado neste aparelho, aguardando sincronização.`
        : `Registro guardado com humor “${savedMood}”.`,
    );
    await load(me);
    setSaving(false);
  }

  async function saveJournal(e: React.FormEvent) {
    e.preventDefault();
    if (mood === null) {
      setError("Escolha como você está agora antes de guardar.");
      return;
    }
    if (!text.trim()) {
      setError("Escreva algo para guardar no diário, ou use “Registrar só o humor”.");
      return;
    }
    await persist(text);
  }

  async function remove(entry: Entry) {
    if (deletingId) return;
    setDeletingId(entry.id);
    setError("");
    setNotice("");
    if (entry.pending) {
      if (!removePendingMoodEntry(me, entry.id)) {
        setError("Não foi possível apagar neste aparelho agora.");
        setDeletingId(null);
        return;
      }
    } else {
      const { error: deleteError } = await supabase
        .from("mood_entries")
        .delete()
        .eq("id", entry.id);
      if (deleteError) {
        setError("Não foi possível apagar agora. Tente novamente quando a internet voltar.");
        setDeletingId(null);
        return;
      }
    }
    setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    setConfirmDeleteId(null);
    setDeletingId(null);
    setNotice("Registro apagado.");
  }

  return (
    <div className="reading-column p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-lg bg-brand-soft text-primary">
          <NotebookPen className="size-6" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Meu diário</h1>
          <p className="text-sm text-muted-foreground">
            Escreva sem pressa. Sem internet, fica neste aparelho (texto legível no armazenamento do
            navegador) e sincroniza depois.
          </p>
        </div>
      </div>

      <form onSubmit={saveJournal} noValidate className="journal-page mt-6 p-5 sm:p-7">
        <p className="text-sm font-medium text-muted-foreground">
          {new Date().toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
        <h2 className="mt-2 text-xl font-semibold text-foreground">Como você está agora?</h2>
        <p className="text-xs text-muted-foreground">
          Marque um humor e escreva para guardar no diário. Se quiser só o humor, use a ação
          separada abaixo — nada é registrado só por tocar num humor.
        </p>
        <div className="mt-4 border-l-2 border-border pl-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Uma pergunta para começar, se ajudar
            </p>
            <p className="mt-0.5 text-sm text-foreground">{prompt}</p>
            <button
              type="button"
              onClick={() => setText((t) => (t ? t + "\n\n" : "") + prompt + "\n")}
              className="mt-2 text-[11px] font-medium text-primary underline underline-offset-2 hover:no-underline"
            >
              Usar como ponto de partida
            </button>
          </div>
        </div>

        <div
          className="mt-4 grid grid-cols-3 gap-2 min-[520px]:grid-cols-5"
          role="group"
          aria-label="Escolher humor"
        >
          {MOODS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setMood(option.value)}
              aria-label={option.label}
              aria-pressed={mood === option.value}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs transition ${
                mood === option.value
                  ? "border-primary bg-brand-soft"
                  : "border-border bg-background hover:border-primary/40"
              }`}
            >
              <span className="text-2xl" aria-hidden>
                {option.emoji}
              </span>
              <span className="text-muted-foreground">{option.label}</span>
            </button>
          ))}
        </div>
        <label htmlFor="diario-texto" className="mt-4 block text-sm font-medium text-foreground">
          Seu registro
        </label>
        <textarea
          id="diario-texto"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          maxLength={2000}
          placeholder="O que está passando pela sua cabeça hoje?"
          aria-describedby="diario-texto-ajuda"
          className="journal-textarea mt-1"
        />
        <p id="diario-texto-ajuda" className="text-xs text-muted-foreground">
          {text.length}/2000 caracteres. Sem texto, nada é guardado pelo botão principal.
        </p>
        {notice && (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving || !me || mood === null || !text.trim()}
            className="btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Salvando..." : "Guardar no diário"}
          </button>
          {(text || mood !== null) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setText("");
                setMood(null);
                setConfirmMoodOnly(false);
                setError("");
                setNotice("Rascunho limpo. Nada foi guardado.");
              }}
              className="rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted"
            >
              Cancelar e limpar rascunho
            </button>
          )}
          {!confirmMoodOnly ? (
            <button
              type="button"
              disabled={saving || !me || mood === null}
              onClick={() => setConfirmMoodOnly(true)}
              className="rounded-full border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-brand-soft"
            >
              Registrar só o humor
            </button>
          ) : (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <span>
                Registrar só o humor “{MOODS.find((o) => o.value === mood)?.label}”, sem texto?
              </span>
              <button
                type="button"
                disabled={saving || !me}
                onClick={() => void persist("")}
                className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                Confirmar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmMoodOnly(false)}
                className="rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
              >
                Cancelar
              </button>
            </span>
          )}
        </div>
      </form>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-foreground">Seus registros</h2>
        {loadError && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <p>{loadError}</p>
            {me && (
              <button
                type="button"
                onClick={() => void load(me)}
                className="mt-2 font-semibold underline underline-offset-2"
              >
                Tentar carregar de novo
              </button>
            )}
          </div>
        )}
        {entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhum registro ainda. O primeiro pode ser só o humor de agora.
          </p>
        ) : (
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="flex gap-3 border-b border-border py-4">
                <span className="text-2xl" aria-hidden>
                  {EMOJIS[e.mood]}
                </span>
                <div className="flex-1">
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {new Date(e.created_at).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  {e.note && (
                    <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">
                      {e.note}
                    </p>
                  )}
                  {e.pending && (
                    <p className="mt-2 text-xs font-medium text-primary">
                      Guardado neste aparelho · aguardando sincronização
                    </p>
                  )}
                </div>
                {confirmDeleteId === e.id ? (
                  <span className="flex shrink-0 flex-col gap-1">
                    <button
                      type="button"
                      disabled={deletingId === e.id}
                      onClick={() => void remove(e)}
                      className="rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground disabled:opacity-60"
                    >
                      {deletingId === e.id ? "Apagando…" : "Confirmar apagar"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === e.id}
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                    >
                      Cancelar
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(e.id)}
                    aria-label="Apagar registro"
                    className="grid size-11 shrink-0 place-items-center self-start rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
