import { useEffect, useState } from "react";
import { Sun, Moon, MonitorSmartphone, MoonStar } from "lucide-react";
import {
  loadNightMode,
  loadTheme,
  saveNightMode,
  saveTheme,
  type NightMode,
  type Theme,
} from "@/lib/theme";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("auto");
  const [night, setNight] = useState<NightMode>("auto");
  useEffect(() => {
    setTheme(loadTheme());
    setNight(loadNightMode());
  }, []);

  const opts: { value: Theme; label: string; Icon: typeof Sun }[] = [
    { value: "light", label: "Claro", Icon: Sun },
    { value: "dark", label: "Escuro", Icon: Moon },
    { value: "auto", label: "Sistema", Icon: MonitorSmartphone },
  ];

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-medium">Aparência</h2>
      <p className="mt-1 text-sm text-muted-foreground">Escolha o tema visual do aplicativo.</p>
      <div role="radiogroup" aria-label="Tema" className="mt-3 grid grid-cols-3 gap-2">
        {opts.map(({ value, label, Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={theme === value}
            onClick={() => {
              setTheme(value);
              saveTheme(value);
            }}
            className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-3 text-xs font-medium transition ${
              theme === value
                ? "border-primary bg-brand-soft text-primary"
                : "border-border bg-background hover:bg-muted"
            }`}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className="mt-5 border-t border-border pt-4">
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          <MoonStar className="size-4 text-primary" aria-hidden /> Modo noite quente
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Cores escuras e aquecidas, mais suaves para os olhos. No automático, entra sozinho das 19h
          às 6h — sem forçar quem escolheu o tema claro. Texto maior e reduzir animações ficam em
          Acessibilidade, logo abaixo.
        </p>
        <div
          role="radiogroup"
          aria-label="Modo noite quente"
          className="mt-3 grid grid-cols-3 gap-2"
        >
          {(
            [
              { value: "auto", label: "Automático" },
              { value: "on", label: "Sempre" },
              { value: "off", label: "Desligado" },
            ] as { value: NightMode; label: string }[]
          ).map(({ value, label }) => (
            <button
              key={value}
              role="radio"
              aria-checked={night === value}
              onClick={() => {
                setNight(value);
                saveNightMode(value);
              }}
              className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                night === value
                  ? "border-primary bg-brand-soft text-primary"
                  : "border-border bg-background hover:bg-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
