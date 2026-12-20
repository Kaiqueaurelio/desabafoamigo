import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Check } from "lucide-react";
import {
  enqueueMoodEntry,
  readPendingMoodEntries,
  syncPendingMoodEntries,
} from "@/lib/offlineMoodQueue";

const MOODS = [
  { v: 1, label: "Muito mal", size: "size-3" },
  { v: 2, label: "Mal", size: "size-4" },
  { v: 3, label: "Neutro", size: "size-5" },
  { v: 4, label: "Bem", size: "size-6" },
  { v: 5, label: "Muito bem", size: "size-7" },
] as const;

export function MoodCheckIn({ userId }: { userId: string }) {
  const [last, setLast] = useState<{ mood: number; created_at: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    (async () => {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("mood_entries")
        .select("mood, created_at")
        .eq("user_id", userId)
        .gte("created_at", since.toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const pendingEntries = readPendingMoodEntries(userId);
      const latestPending = pendingEntries[pendingEntries.length - 1];
      if (latestPending) {
        setLast(latestPending);
        setPending(true);
      } else if (data) setLast(data);
    })();
  }, [userId]);

  async function pick(mood: number) {
    if (saving) return;
    setSaving(true);
    let entry;
    try {
      entry = enqueueMoodEntry({ userId, mood });
    } catch {
      setSaveError("Não foi possível guardar neste aparelho.");
      setSaving(false);
      return;
    }
    setSaveError("");
    setLast(entry);
    setPending(true);
    await syncPendingMoodEntries(userId);
    const stillPending = readPendingMoodEntries(userId).some((item) => item.id === entry.id);
    setPending(stillPending);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
    setSaving(false);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-primary">Como você está agora?</h3>
          <p className="text-xs text-muted-foreground">
            Um toque só. Sem sequência, pontos ou cobrança.
          </p>
        </div>
        {justSaved && (
          <span className="inline-flex items-center gap-1 text-xs text-primary">
            <Check className="size-3.5" /> {pending ? "Guardado no aparelho" : "Registrado"}
          </span>
        )}
      </div>
      {saveError && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {saveError}
        </p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2 min-[520px]:grid-cols-5">
        {MOODS.map((m) => (
          <button
            key={m.v}
            onClick={() => pick(m.v)}
            disabled={saving}
            aria-label={m.label}
            aria-pressed={last?.mood === m.v}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border p-2 text-xs transition-colors ${last?.mood === m.v ? "border-primary bg-brand-soft" : "border-border bg-background hover:border-primary/40"}`}
          >
            <span
              aria-hidden
              className={`${m.size} rounded-full ${last?.mood === m.v ? "bg-primary" : "bg-brand-soft ring-1 ring-border"}`}
            />
            <span className="text-muted-foreground">{m.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
