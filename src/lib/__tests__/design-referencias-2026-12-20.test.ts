import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = readFileSync("src/routes/index.tsx", "utf8");
const inicio = readFileSync("src/routes/_authenticated/inicio.tsx", "utf8");
const mood = readFileSync("src/components/MoodCheckIn.tsx", "utf8");

describe("referências de design (Mobbin/Dribbble/21st/Awwwards/Behance)", () => {
  it("CTA do card principal da landing tem contraste invertido", () => {
    expect(landing).toContain('"bg-primary-foreground text-primary"');
  });
  it("emergência da landing é discável com alvo de 44px", () => {
    for (const n of ["188", "192", "190", "193"]) expect(landing).toContain(`tel:${n}`);
    expect(landing).toContain("min-h-11 items-center rounded-md px-1");
  });
  it("check-in de humor sem emoji, com aria-pressed e sem cobrança", () => {
    expect(mood).not.toContain("emoji");
    expect(mood).toContain("aria-pressed");
    expect(mood).toContain("Sem sequência, pontos ou cobrança");
  });
  it("push vem depois do bem-estar e fila não duplica nos caminhos", () => {
    expect(inicio.indexOf("MoodCheckIn")).toBeLessThan(inicio.indexOf("PushNotificationCard"));
    expect(inicio).toContain('to="/respirar"');
    expect(inicio).not.toContain('title="Fila de voluntários"');
  });
});
