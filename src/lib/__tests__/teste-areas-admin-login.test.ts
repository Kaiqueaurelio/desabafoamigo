import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const shell = readFileSync("src/components/AppShell.tsx", "utf8");
const pending = readFileSync("src/components/RoutePending.tsx", "utf8");
const auth = readFileSync("src/routes/auth.tsx", "utf8");
const inicio = readFileSync("src/routes/_authenticated/inicio.tsx", "utf8");
const conversar = readFileSync("src/routes/_authenticated/conversar.tsx", "utf8").replace(
  /\s+/g,
  " ",
);

describe("correções do teste visual", () => {
  it("botões de área não truncam e só o ambiente atual tem destaque", () => {
    expect(shell).toContain("grid grid-cols-2");
    expect(shell).toContain("col-span-2");
    expect(shell).not.toContain("flex-1 truncate rounded-md");
    // Administração inativa não fica roxa como se estivesse selecionada.
    expect(shell).not.toContain('a.id === "admin"\n                  ? "bg-primary');
    expect(shell).toContain("bg-primary font-semibold text-primary-foreground");
  });

  it("avatar do menu aparece mesmo sem apelido (admin)", () => {
    expect(shell).toContain("avatarUrl(alias || aliasLabel, 64)");
  });

  it("foto da Ella ao lado do logo no carregamento, não sobre ele", () => {
    expect(pending).not.toContain("absolute -bottom-1 -right-2");
    expect(pending).toContain("flex shrink-0 items-center gap-2");
  });

  it("login sem vão gigante entre título e ações", () => {
    expect(auth).not.toContain("mt-auto pt-10");
    expect(auth).toContain("sm:justify-center");
  });

  it("admin sem apelido vê saudação e avatar reais na inicial", () => {
    expect(inicio).toContain("Olá, Administrador");
    expect(inicio).toContain('avatarUrl(alias || (isAdmin ? "Administrador"');
  });

  it("voluntário indisponível: mensagem coerente e erro distinto de carregando", () => {
    expect(conversar).toContain("Entrar na fila e aguardar");
    expect(conversar).toContain("não chama ninguém na hora");
    expect(conversar).toContain("Não conseguimos confirmar se há voluntário disponível agora");
    expect(conversar).toContain("setAvailabilityError(true)");
  });
});
