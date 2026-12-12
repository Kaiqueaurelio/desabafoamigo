import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const inicio = readFileSync("src/routes/_authenticated/inicio.tsx", "utf8");
const shell = readFileSync("src/components/AppShell.tsx", "utf8");
const landing = readFileSync("src/routes/index.tsx", "utf8");

describe("foto da Ella no card e na navegação", () => {
  it("card inicial usa a foto circular, sem robô", () => {
    expect(inicio).toContain("ellaAvatarUrl");
    expect(inicio).toContain('alt="Ella Ribeiro"');
    expect(inicio).not.toContain("<Bot");
  });

  it("navegação usa a foto circular da Ella, sem robô", () => {
    expect(shell).toContain("ellaAvatarUrl");
    expect(shell).toContain("rounded-full object-cover");
    expect(shell).not.toContain("icon: Bot");
  });

  it("card da landing usa a foto circular, sem robô", () => {
    expect(landing).toContain("ellaAvatarUrl");
    expect(landing).toContain('alt="Ella Ribeiro"');
    expect(landing).not.toContain("<Bot");
  });
});
