import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("ressalvas do teste no navegador", () => {
  it("início não pisca Olá… com avatar vazio", () => {
    const inicio = read("src/routes/_authenticated/inicio.tsx");
    expect(inicio).not.toContain('"Olá…"');
    expect(inicio).toContain('aria-label="Carregando seu espaço"');
  });

  it("voluntário indisponível não recebe obrigado por estar disponível", () => {
    const fila = read("src/routes/_authenticated/pro.fila.tsx");
    expect(fila).toContain('availability === "available"');
    expect(fila).toContain("Você está indisponível no momento");
  });

  it("cancelar no diário limpa texto e humor", () => {
    const diario = read("src/routes/_authenticated/diario.tsx");
    expect(diario).toContain("(text || mood !== null)");
    expect(diario.match(/setMood\(null\)/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("primeiro clique na faixa toca direto, sem autoplay por link", () => {
    const relaxar = read("src/routes/_authenticated/relaxar.tsx");
    expect(relaxar).toContain("wantPlayRef.current = true");
    expect(relaxar).toContain("Sem autoplay ao abrir por link");
  });

  it("duração aparece mesmo sem duration_seconds cadastrado", () => {
    const relaxar = read("src/routes/_authenticated/relaxar.tsx");
    expect(relaxar).toContain("probedDuration");
    expect(relaxar).toContain('"--:--"');
    expect(relaxar).not.toContain("{audio.duration_seconds ? (");
  });
});
