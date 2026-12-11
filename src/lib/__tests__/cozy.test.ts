import { beforeEach, describe, expect, it } from "vitest";
import {
  ARRIVAL_OPTIONS,
  completeCheckIn,
  greetingForHour,
  loadCheckIn,
  loadFavoriteAudioIds,
  loadKeptPhrase,
  loadLastAudio,
  saveKeptPhrase,
  saveLastAudio,
  setCheckInOptIn,
  shouldAskCheckIn,
  sleepFadeFactor,
  sleepTimerRemainingSeconds,
} from "../cozy";
import { isNightHour, resolveAppearance } from "../theme";

beforeEach(() => {
  localStorage.clear();
});

describe("lote aconchegante", () => {
  it("saúda conforme o horário", () => {
    expect(greetingForHour(8)).toBe("Bom dia");
    expect(greetingForHour(15)).toBe("Boa tarde");
    expect(greetingForHour(21)).toBe("Boa noite");
    expect(greetingForHour(2)).toBe("Boa noite");
  });

  it("chegada acolhedora leva cada sentimento ao cuidado certo", () => {
    const byId = Object.fromEntries(ARRIVAL_OPTIONS.map((o) => [o.id, o.to]));
    expect(byId).toEqual({
      ansioso: "/ia",
      triste: "/conversar",
      cansado: "/relaxar",
      relaxar: "/respirar",
    });
  });

  it("último áudio e frase guardada não vazam entre usuários", () => {
    saveLastAudio("user-a", { id: "audio-1", title: "Hipnose para dormir" });
    saveKeptPhrase("user-a", "um dia de cada vez");
    expect(loadLastAudio("user-a")?.id).toBe("audio-1");
    expect(loadLastAudio("user-b")).toBeNull();
    expect(loadKeptPhrase("user-a")).toBe("um dia de cada vez");
    expect(loadKeptPhrase("user-b")).toBe("");
    expect(loadLastAudio(null)).toBeNull();
  });

  it("favoritos são lidos só da chave do usuário", () => {
    localStorage.setItem("desabafo:relaxar:favs:user-a", JSON.stringify(["x", "y"]));
    localStorage.setItem("desabafo:relaxar:favs", JSON.stringify(["vazado"]));
    expect(loadFavoriteAudioIds("user-a")).toEqual(["x", "y"]);
    expect(loadFavoriteAudioIds("user-b")).toEqual([]);
  });

  it("check-in só pergunta no dia seguinte, com opt-in, uma vez", () => {
    const day1 = new Date(2026, 11, 11, 20, 0);
    const day2 = new Date(2026, 11, 12, 8, 0);
    expect(shouldAskCheckIn(loadCheckIn("user-a"), day2)).toBe(false);
    setCheckInOptIn("user-a", true, day1);
    expect(shouldAskCheckIn(loadCheckIn("user-a"), day1)).toBe(false);
    expect(shouldAskCheckIn(loadCheckIn("user-a"), day2)).toBe(true);
    completeCheckIn("user-a", day2);
    expect(shouldAskCheckIn(loadCheckIn("user-a"), day2)).toBe(false);
    setCheckInOptIn("user-a", false, day2);
    expect(shouldAskCheckIn(loadCheckIn("user-a"), new Date(2026, 11, 13, 8, 0))).toBe(false);
  });

  it("timer para dormir calcula restante e fade sem sair de [0,1]", () => {
    expect(sleepTimerRemainingSeconds(0, 0, 60_000, 300)).toBeNull();
    expect(sleepTimerRemainingSeconds(5, 0, 60_000, 300)).toBe(240);
    expect(sleepTimerRemainingSeconds("end", 0, 60_000, 42)).toBe(42);
    expect(sleepFadeFactor(null)).toBe(1);
    expect(sleepFadeFactor(60)).toBe(1);
    expect(sleepFadeFactor(10)).toBe(0.5);
    expect(sleepFadeFactor(0)).toBe(0);
    expect(sleepFadeFactor(-5)).toBe(0);
  });

  it("modo noite quente respeita tema claro explícito e horário", () => {
    expect(isNightHour(20)).toBe(true);
    expect(isNightHour(10)).toBe(false);
    expect(resolveAppearance("light", "on", 22, true)).toEqual({ dark: false, warm: false });
    expect(resolveAppearance("auto", "auto", 22, false)).toEqual({ dark: true, warm: true });
    expect(resolveAppearance("auto", "auto", 10, false)).toEqual({ dark: false, warm: false });
    expect(resolveAppearance("dark", "off", 22, false)).toEqual({ dark: true, warm: false });
    expect(resolveAppearance("auto", "on", 10, false)).toEqual({ dark: true, warm: true });
  });
});
