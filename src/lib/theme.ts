export type Theme = "light" | "dark" | "auto";
const KEY = "desabafo:theme";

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

export function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "auto" && prefersDark);
  root.classList.toggle("dark", dark);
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

/** Escuta mudanças no sistema quando o modo é 'auto'. */
export function watchSystemTheme() {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => {
    if (loadTheme() === "auto") applyTheme("auto");
  };
  mq.addEventListener?.("change", handler);
  return () => mq.removeEventListener?.("change", handler);
}
