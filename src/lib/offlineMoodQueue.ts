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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isPendingMoodEntry(value: unknown, userId: string): value is PendingMoodEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<PendingMoodEntry>;
  const created = typeof entry.created_at === "string" ? Date.parse(entry.created_at) : NaN;
  return (
    typeof entry.id === "string" &&
    UUID_RE.test(entry.id) &&
    entry.user_id === userId &&
    typeof entry.mood === "number" &&
    Number.isInteger(entry.mood) &&
    entry.mood >= 1 &&
    entry.mood <= 5 &&
    (entry.note === null || (typeof entry.note === "string" && entry.note.length <= 2000)) &&
    !Number.isNaN(created) &&
    created <= Date.now() + 86400000 &&
    created > Date.now() - 366 * 86400000
  );
}
function quarantineKey(userId: string) {
  return `${STORAGE_PREFIX}quarantine:${userId}`;
}
export function readQuarantinedMoodEntries(userId: string): unknown[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(quarantineKey(userId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function quarantine(userId: string, items: unknown[]) {
  if (!items.length) return;
  try {
    const current = readQuarantinedMoodEntries(userId);
    localStorage.setItem(quarantineKey(userId), JSON.stringify([...current, ...items].slice(-50)));
  } catch {
    /* best effort; original queue write below still reports failure */
  }
}

export function readPendingMoodEntries(userId: string): PendingMoodEntry[] {
  if (typeof window === "undefined" || !userId) return [];
  const raw = localStorage.getItem(storageKey(userId));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      quarantine(userId, [raw]);
      return [];
    }
    const valid: PendingMoodEntry[] = [];
    const invalid: unknown[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      if (isPendingMoodEntry(entry, userId) && !seen.has(entry.id)) {
        seen.add(entry.id);
        valid.push(entry);
      } else invalid.push(entry);
    }
    if (invalid.length) quarantine(userId, invalid);
    return valid.sort((a, b) => a.created_at.localeCompare(b.created_at));
  } catch {
    quarantine(userId, [raw]);
    return [];
  }
}

function writePendingMoodEntries(userId: string, entries: PendingMoodEntry[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (entries.length === 0) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(OFFLINE_MOOD_QUEUE_EVENT, { detail: { userId } }));
    return true;
  } catch {
    return false;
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
  if (
    !writePendingMoodEntries(input.userId, [...entries, entry]) ||
    !readPendingMoodEntries(input.userId).some((e) => e.id === entry.id)
  ) {
    throw new Error(
      "Não foi possível guardar neste aparelho. Seu texto foi mantido; tente novamente online.",
    );
  }
  return entry;
}

export function removePendingMoodEntry(userId: string, entryId: string): boolean {
  return writePendingMoodEntries(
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
    // Per-item sync: one invalid entry cannot block the rest.
    const done = new Set<string>();
    for (const entry of pending) {
      const { error } = await supabase
        .from("mood_entries")
        .upsert(entry, { onConflict: "id", ignoreDuplicates: true });
      if (!error) done.add(entry.id);
      else if (/^(22|23)/.test(error.code ?? "")) {
        quarantine(sessionUserId, [entry]);
        done.add(entry.id);
      }
    }
    if (done.size)
      writePendingMoodEntries(
        sessionUserId,
        readPendingMoodEntries(sessionUserId).filter((e) => !done.has(e.id)),
      );
    return done.size;
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
