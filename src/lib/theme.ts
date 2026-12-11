export type Theme = "light" | "dark" | "auto";
const KEY = "desabafo:theme";

/**
 * Modo noite quente: paleta escura e aquecida, mais suave para os olhos.
 * - "auto" (padrão): entra sozinho à noite (19h–6h), sem forçar quem
 *   escolheu tema claro explicitamente.
 * - "on": sempre ligado. "off": nunca.
 */
export type NightMode = "auto" | "on" | "off";
const NIGHT_KEY = "desabafo:night-warm";

export function loadTheme(): Theme {
  if (typeof window === "undefined") return "auto";
  let v: string | null = null;
  try {
    v = localStorage.getItem(KEY);
  } catch {
    /* ignore */
  }
  return v === "light" || v === "dark" ? v : "auto";
}

export function loadNightMode(): NightMode {
  if (typeof window === "undefined") return "auto";
  try {
    const v = localStorage.getItem(NIGHT_KEY);
    return v === "on" || v === "off" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function isNightHour(hour: number): boolean {
  return hour >= 19 || hour < 6;
}

/** Decide escuro + quente a partir das preferências. Puro, para teste. */
export function resolveAppearance(
  theme: Theme,
  night: NightMode,
  hour: number,
  prefersDark: boolean,
): { dark: boolean; warm: boolean } {
  if (theme === "light") return { dark: false, warm: false };
  const nightNow = night === "on" || (night === "auto" && isNightHour(hour));
  const dark = theme === "dark" || prefersDark || nightNow;
  return { dark, warm: dark && nightNow };
}

export function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const { dark, warm } = resolveAppearance(
    theme,
    loadNightMode(),
    new Date().getHours(),
    Boolean(prefersDark),
  );
  root.classList.toggle("dark", dark);
  root.classList.toggle("night-warm", warm);
}

export function saveTheme(theme: Theme) {
  if (typeof window === "undefined") return;
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* applied for this session */
  }
}

export function saveNightMode(night: NightMode) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(NIGHT_KEY, night);
  } catch {
    /* applied for this session */
  }
  applyTheme(loadTheme());
}

/** Escuta mudanças no sistema quando o modo é 'auto'. */
export function watchSystemTheme() {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => {
    if (loadTheme() === "auto") applyTheme("auto");
  };
  mq.addEventListener?.("change", handler);
  // Reavalia o modo noite quente ao virar o horário, sem recarregar.
  const timer = window.setInterval(() => applyTheme(loadTheme()), 5 * 60 * 1000);
  return () => {
    mq.removeEventListener?.("change", handler);
    window.clearInterval(timer);
  };
}
