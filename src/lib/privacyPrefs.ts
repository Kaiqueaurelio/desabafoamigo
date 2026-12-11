export type PrivacyPrefs = {
  aiConsent: boolean;
  keepAiHistory: boolean;
  rememberAiContext: boolean;
  retentionDays: 0 | 7 | 30;
};

export const DEFAULT_PREFS: PrivacyPrefs = {
  aiConsent: false,
  keepAiHistory: false,
  rememberAiContext: false,
  retentionDays: 0,
};

// Consentimento e histórico da Ella são por usuário: aparelhos compartilhados
// não podem expor as escolhas/conversa de uma conta para a próxima.
// As chaves antigas sem dono (da_privacy_prefs / da_ai_history) não são
// migradas porque não dá para saber a quem pertenciam — são apagadas.
const LEGACY_PREFS_KEY = "da_privacy_prefs";
const LEGACY_AI_HISTORY_KEY = "da_ai_history";

export function privacyPrefsKey(userId: string) {
  return `da_privacy_prefs:${userId}`;
}
export function aiHistoryKey(userId: string) {
  return `da_ai_history:${userId}`;
}
/** @deprecated Use aiHistoryKey(userId). Mantido só para limpeza da chave antiga. */
export const AI_HISTORY_KEY = LEGACY_AI_HISTORY_KEY;

function removeLegacyKeys() {
  try {
    localStorage.removeItem(LEGACY_PREFS_KEY);
    localStorage.removeItem(LEGACY_AI_HISTORY_KEY);
  } catch {
    /* armazenamento indisponível */
  }
}

export function loadPrefs(userId?: string | null): PrivacyPrefs {
  removeLegacyKeys();
  if (!userId) return DEFAULT_PREFS;
  try {
    return {
      ...DEFAULT_PREFS,
      ...JSON.parse(localStorage.getItem(privacyPrefsKey(userId)) || "{}"),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: PrivacyPrefs, userId?: string | null) {
  removeLegacyKeys();
  if (!userId) return;
  try {
    localStorage.setItem(privacyPrefsKey(userId), JSON.stringify(p));
  } catch {
    /* armazenamento indisponível */
  }
}

export function clearAiHistory(userId?: string | null) {
  removeLegacyKeys();
  if (!userId) return;
  try {
    localStorage.removeItem(aiHistoryKey(userId));
  } catch {
    /* armazenamento indisponível */
  }
}

/**
 * Limpeza de dados sensíveis locais no logout.
 * Apaga consentimento, histórico da Ella e cache de apelido do usuário que sai.
 * A fila offline do diário (desabafo:offline-mood-queue:<userId>) NÃO é apagada:
 * é uma pendência de sincronização do próprio usuário, já isolada por userId e
 * invisível para a próxima conta; apagá-la perderia registros sem aviso.
 */
export function clearLocalSensitiveData(userId?: string | null) {
  removeLegacyKeys();
  if (!userId) return;
  try {
    localStorage.removeItem(privacyPrefsKey(userId));
    localStorage.removeItem(aiHistoryKey(userId));
    localStorage.removeItem(`desabafo:alias:${userId}`);
  } catch {
    /* armazenamento indisponível */
  }
}
