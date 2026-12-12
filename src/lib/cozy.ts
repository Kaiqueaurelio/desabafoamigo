/**
 * Lote aconchegante: acolhimento na chegada, continuar de onde parou,
 * fechamento gentil e check-in do dia seguinte.
 *
 * Tudo é local ao aparelho e isolado por usuário (chave com o id), sem
 * migration e sem envio ao servidor. Visitante anônimo também tem id de
 * sessão, então o isolamento vale para ele também.
 */

export type ArrivalMood = "ansioso" | "triste" | "cansado" | "relaxar";

export const ARRIVAL_OPTIONS: ReadonlyArray<{
  id: ArrivalMood;
  label: string;
  hint: string;
  to: "/ia" | "/conversar" | "/relaxar" | "/respirar";
}> = [
  { id: "ansioso", label: "Ansioso(a)", hint: "Conversar com a Ella agora", to: "/ia" },
  { id: "triste", label: "Triste", hint: "Falar com um voluntário", to: "/conversar" },
  { id: "cansado", label: "Cansado(a)", hint: "Áudios para descansar e dormir", to: "/relaxar" },
  { id: "relaxar", label: "Só quero relaxar", hint: "Respirar por um minuto", to: "/respirar" },
];

export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* armazenamento opcional */
  }
}

function storageRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* armazenamento opcional */
  }
}

/* ---------- Continuar de onde parou: último áudio ---------- */

export type LastAudio = { id: string; title: string; at: number };

const lastAudioKey = (userId: string) => `desabafo:cozy:last-audio:${userId}`;

export function saveLastAudio(userId: string | null, audio: { id: string; title: string }) {
  if (!userId || !audio.id) return;
  storageSet(
    lastAudioKey(userId),
    JSON.stringify({ id: audio.id, title: audio.title.slice(0, 160), at: Date.now() }),
  );
}

export function loadLastAudio(userId: string | null): LastAudio | null {
  if (!userId) return null;
  try {
    const parsed: unknown = JSON.parse(storageGet(lastAudioKey(userId)) ?? "null");
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as LastAudio).id === "string" &&
      typeof (parsed as LastAudio).title === "string"
    ) {
      return parsed as LastAudio;
    }
  } catch {
    /* registro inválido é ignorado */
  }
  return null;
}

/** Favoritos já guardados pelo Relaxar, sempre na chave do usuário. */
export function loadFavoriteAudioIds(userId: string | null): string[] {
  if (!userId) return [];
  try {
    const parsed: unknown = JSON.parse(storageGet(`desabafo:relaxar:favs:${userId}`) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 50)
      : [];
  } catch {
    return [];
  }
}

/* ---------- Fechamento gentil: frase que ajudou ---------- */

const keptPhraseKey = (userId: string) => `desabafo:cozy:kept-phrase:${userId}`;

export function saveKeptPhrase(userId: string | null, phrase: string) {
  const clean = phrase.trim().slice(0, 280);
  if (!userId || !clean) return false;
  storageSet(keptPhraseKey(userId), clean);
  return true;
}

export function loadKeptPhrase(userId: string | null): string {
  if (!userId) return "";
  return storageGet(keptPhraseKey(userId)) ?? "";
}

export function clearKeptPhrase(userId: string | null) {
  if (userId) storageRemove(keptPhraseKey(userId));
}

/* ---------- Check-in do dia seguinte (opt-in, local) ---------- */

export type CheckInState = {
  /** A pessoa aceitou ser perguntada no dia seguinte. */
  optIn: boolean;
  /** Dia (AAAA-MM-DD local) da última conversa encerrada / opt-in. */
  armedOn: string | null;
  /** Dia em que a pergunta já foi mostrada/respondida/dispensada. */
  answeredOn: string | null;
};

const checkInKey = (userId: string) => `desabafo:cozy:checkin:${userId}`;

export function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadCheckIn(userId: string | null): CheckInState {
  const empty: CheckInState = { optIn: false, armedOn: null, answeredOn: null };
  if (!userId) return empty;
  try {
    const parsed: unknown = JSON.parse(storageGet(checkInKey(userId)) ?? "null");
    if (parsed && typeof parsed === "object") {
      const p = parsed as Partial<CheckInState>;
      return {
        optIn: p.optIn === true,
        armedOn: typeof p.armedOn === "string" ? p.armedOn : null,
        answeredOn: typeof p.answeredOn === "string" ? p.answeredOn : null,
      };
    }
  } catch {
    /* registro inválido é ignorado */
  }
  return empty;
}

function saveCheckIn(userId: string, state: CheckInState) {
  storageSet(checkInKey(userId), JSON.stringify(state));
}

/** Liga/desliga o check-in. Ao ligar, arma para o dia seguinte. */
export function setCheckInOptIn(userId: string | null, optIn: boolean, now = new Date()) {
  if (!userId) return;
  const current = loadCheckIn(userId);
  saveCheckIn(userId, {
    optIn,
    armedOn: optIn ? localDayKey(now) : null,
    answeredOn: current.answeredOn,
  });
}

/**
 * Mostra a pergunta somente se a pessoa aceitou, se já passou pelo menos
 * um dia desde que armou e se ainda não respondeu/dispensou hoje.
 */
export function shouldAskCheckIn(state: CheckInState, now = new Date()): boolean {
  if (!state.optIn || !state.armedOn) return false;
  const today = localDayKey(now);
  if (state.armedOn >= today) return false;
  return state.answeredOn !== today;
}

/** Responder ou dispensar encerra o ciclo e rearma para amanhã. */
export function completeCheckIn(userId: string | null, now = new Date()) {
  if (!userId) return;
  const current = loadCheckIn(userId);
  const today = localDayKey(now);
  saveCheckIn(userId, { optIn: current.optIn, armedOn: today, answeredOn: today });
}

/* ---------- Timer para dormir ---------- */

export type SleepTimerChoice = 0 | 5 | 10 | 15 | 30 | "end";

export const SLEEP_TIMER_OPTIONS: ReadonlyArray<{ value: SleepTimerChoice; label: string }> = [
  { value: 0, label: "Sem timer" },
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: "end", label: "Fim do áudio" },
];

/** Segundos restantes até pausar; null = sem pausa programada. */
export function sleepTimerRemainingSeconds(
  choice: SleepTimerChoice,
  startedAtMs: number | null,
  nowMs: number,
  trackRemainingSeconds: number,
): number | null {
  if (choice === 0 || startedAtMs === null) return null;
  if (choice === "end") {
    return Number.isFinite(trackRemainingSeconds) && trackRemainingSeconds > 0
      ? trackRemainingSeconds
      : null;
  }
  return choice * 60 - (nowMs - startedAtMs) / 1000;
}

/**
 * Fator de volume do fade-out: 1 longe do fim, descendo até 0 nos
 * últimos `fadeSeconds`. Nunca sai de [0, 1].
 */
export function sleepFadeFactor(remainingSeconds: number | null, fadeSeconds = 20): number {
  if (remainingSeconds === null) return 1;
  if (remainingSeconds <= 0) return 0;
  if (remainingSeconds >= fadeSeconds) return 1;
  return remainingSeconds / fadeSeconds;
}

/* ---------- Áudios por momento ---------- */
export const AUDIO_MOMENTS = [
  { id: "dormir", label: "Não consigo dormir", category: "sono" },
  { id: "ansiedade", label: "Estou ansioso(a)", category: "autoajuda" },
  { id: "acalmar", label: "Preciso me acalmar", category: "respiracao" },
  { id: "descansar", label: "Quero descansar", category: "meditacao" },
] as const;
export type AudioMoment = (typeof AUDIO_MOMENTS)[number]["id"];
export function categoryForMoment(momento: string | undefined): string | null {
  return AUDIO_MOMENTS.find((m) => m.id === momento)?.category ?? null;
}
