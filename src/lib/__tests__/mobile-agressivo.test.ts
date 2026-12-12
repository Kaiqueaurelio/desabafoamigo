import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("mobile agressivo", () => {
  it("menu inferior tem no máximo 5 itens com Mais e rótulos curtos", () => {
    const shell = read("src/components/AppShell.tsx");
    expect(shell).toContain("grid-cols-5");
    expect(shell).toContain('label: "Ella"');
    expect(shell).toContain('label: "Pessoa"');
    expect(shell).toContain("Mais opções");
  });

  it("humores quebram em grade e chips têm alvo de 44px", () => {
    expect(read("src/components/MoodCheckIn.tsx")).toContain("grid-cols-3");
    expect(read("src/routes/_authenticated/diario.tsx")).toContain("grid-cols-3");
    expect(read("src/styles.css")).toContain("min-height: 2.75rem");
    expect(read("src/styles.css")).toContain("scroll-margin-top: 5.5rem");
  });

  it("player empilha no celular, esconde volume e mostra durações", () => {
    const relaxar = read("src/routes/_authenticated/relaxar.tsx");
    expect(relaxar).toContain("flex-col gap-1");
    expect(relaxar).toContain("hidden items-center gap-2 lg:flex");
    expect(relaxar).toContain("{fmt(progress)} / {fmt(duration)}");
    expect(relaxar).toContain('aria-label="Fechar player"');
    expect(relaxar).toContain("size-11 shrink-0 place-items-center rounded-full");
  });

  it("Ajuda e lixeira têm alvo mínimo de 44px", () => {
    expect(read("src/components/EmergencyButton.tsx")).toContain("min-h-11 min-w-11");
    expect(read("src/routes/_authenticated/diario.tsx")).toContain("grid size-11 shrink-0");
  });
});
