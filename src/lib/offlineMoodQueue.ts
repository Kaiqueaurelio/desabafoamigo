import { supabase } from "@/integrations/supabase/client";

export type PendingMoodEntry = {
  id: string;
  user_id: string;
  mood: number;
  note: string | null;
  created_at: string;
};

const STORAGE_PREFIX = "desabafo:offline-mood-queue:";
export const OFFLINE_MOOD_QUEUE_EVENT = "desabafo:offline-mood-queue";

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function isPendingMoodEntry(value: unknown, userId: string): value is PendingMoodEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<PendingMoodEntry>;
  return (
    typeof entry.id === "string" &&
    entry.user_id === userId &&
    typeof entry.mood === "number" &&
    entry.mood >= 1 &&
    entry.mood <= 5 &&
    (entry.note === null || typeof entry.note === "string") &&
    typeof entry.created_at === "string" &&
    !Number.isNaN(Date.parse(entry.created_at))
  );
}

export function readPendingMoodEntries(userId: string): PendingMoodEntry[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => isPendingMoodEntry(entry, userId))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  } catch {
    return [];
  }
}

function writePendingMoodEntries(userId: string, entries: PendingMoodEntry[]) {
  if (typeof window === "undefined") return;
  try {
    if (entries.length === 0) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(OFFLINE_MOOD_QUEUE_EVENT, { detail: { userId } }));
  } catch {
    // A fila é uma proteção extra; se o armazenamento estiver indisponível,
    // o fluxo online continua funcionando normalmente.
  }
}

export function enqueueMoodEntry(input: {
  userId: string;
  mood: number;
  note?: string | null;
}): PendingMoodEntry {
  const entry: PendingMoodEntry = {
    id: crypto.randomUUID(),
    user_id: input.userId,
    mood: input.mood,
    note: input.note?.trim() ? input.note.trim().slice(0, 2000) : null,
    created_at: new Date().toISOString(),
  };
  const entries = readPendingMoodEntries(input.userId);
  writePendingMoodEntries(input.userId, [...entries, entry]);
  return entry;
}

export function removePendingMoodEntry(userId: string, entryId: string) {
  writePendingMoodEntries(
    userId,
    readPendingMoodEntries(userId).filter((entry) => entry.id !== entryId),
  );
}

let syncInFlight: Promise<number> | null = null;

/**
 * Envia somente registros do usuário da sessão atual. O UUID é gerado no
 * aparelho e usado como chave primária, então repetir a sincronização não
 * duplica o registro se a resposta anterior tiver se perdido.
 */
export async function syncPendingMoodEntries(userId?: string): Promise<number> {
  if (typeof window === "undefined") return 0;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const { data } = await supabase.auth.getSession();
    const sessionUserId = data.session?.user.id;
    if (!sessionUserId || (userId && userId !== sessionUserId)) return 0;
    if (!navigator.onLine) return 0;

    const pending = readPendingMoodEntries(sessionUserId);
    if (pending.length === 0) return 0;

    const { error } = await supabase
      .from("mood_entries")
      .upsert(pending, { onConflict: "id", ignoreDuplicates: true });
    if (error) return 0;

    const syncedIds = new Set(pending.map((entry) => entry.id));
    writePendingMoodEntries(
      sessionUserId,
      readPendingMoodEntries(sessionUserId).filter((entry) => !syncedIds.has(entry.id)),
    );
    return pending.length;
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
