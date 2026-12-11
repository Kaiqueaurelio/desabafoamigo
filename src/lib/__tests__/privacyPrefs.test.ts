import { beforeEach, describe, expect, it } from "vitest";
import {
  aiHistoryKey,
  clearAiHistory,
  clearLocalSensitiveData,
  loadPrefs,
  privacyPrefsKey,
  savePrefs,
} from "@/lib/privacyPrefs";

describe("privacyPrefs por usuário", () => {
  beforeEach(() => localStorage.clear());

  it("isola consentimento entre usuários e apaga chaves antigas sem dono", () => {
    localStorage.setItem("da_privacy_prefs", JSON.stringify({ aiConsent: true }));
    localStorage.setItem(
      "da_ai_history",
      JSON.stringify({ msgs: [{ role: "user", content: "x" }] }),
    );
    savePrefs(
      { aiConsent: true, keepAiHistory: true, rememberAiContext: false, retentionDays: 7 },
      "user-a",
    );
    expect(loadPrefs("user-a").aiConsent).toBe(true);
    expect(loadPrefs("user-b").aiConsent).toBe(false);
    expect(localStorage.getItem("da_privacy_prefs")).toBeNull();
    expect(localStorage.getItem("da_ai_history")).toBeNull();
  });

  it("logout limpa dados do usuário que sai sem apagar a fila do diário dele", () => {
    localStorage.setItem(privacyPrefsKey("user-a"), "{}");
    localStorage.setItem(aiHistoryKey("user-a"), "{}");
    localStorage.setItem("desabafo:alias:user-a", "Lua");
    localStorage.setItem("desabafo:offline-mood-queue:user-a", "[]");
    localStorage.setItem(aiHistoryKey("user-b"), "{}");
    clearLocalSensitiveData("user-a");
    expect(localStorage.getItem(privacyPrefsKey("user-a"))).toBeNull();
    expect(localStorage.getItem(aiHistoryKey("user-a"))).toBeNull();
    expect(localStorage.getItem("desabafo:alias:user-a")).toBeNull();
    // Pendência do diário é isolada por usuário; não some sem aviso no logout.
    expect(localStorage.getItem("desabafo:offline-mood-queue:user-a")).toBe("[]");
    expect(localStorage.getItem(aiHistoryKey("user-b"))).toBe("{}");
  });

  it("clearAiHistory só apaga o histórico do dono", () => {
    localStorage.setItem(aiHistoryKey("user-a"), "{}");
    localStorage.setItem(aiHistoryKey("user-b"), "{}");
    clearAiHistory("user-a");
    expect(localStorage.getItem(aiHistoryKey("user-a"))).toBeNull();
    expect(localStorage.getItem(aiHistoryKey("user-b"))).toBe("{}");
  });
});
