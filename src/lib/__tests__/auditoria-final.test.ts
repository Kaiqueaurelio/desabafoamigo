import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("auditoria final", () => {
  it("diário não pré-seleciona humor Neutro", () => {
    const diario = read("src/routes/_authenticated/diario.tsx");
    expect(diario).toContain("useState<number | null>(null)");
    expect(diario).not.toContain("useState<number>(3)");
    expect(diario).toContain("Escolha como você está agora antes de guardar.");
  });

  it("palavra bloqueada vazia ou duplicada tem retorno visível", () => {
    const palavras = read("src/routes/admin.palavras.tsx");
    expect(palavras).toContain("Escreva uma palavra ou frase antes de adicionar.");
    expect(palavras).toContain("Esse termo já está cadastrado.");
    expect(palavras).toContain("Não foi possível carregar os termos agora.");
  });

  it("transparência não mostra código interno cru", () => {
    const transparencia = read("src/routes/_authenticated/transparencia.tsx");
    expect(transparencia).toContain('"conversation.opened": "Conversa aberta para atendimento"');
    expect(transparencia).toContain('?? "Evento registrado na sua conta"');
    expect(transparencia).not.toContain('action.replaceAll("_", " ")');
  });

  it("meus dados atualiza por consulta periódica, sem canal realtime quebrado", () => {
    const meusDados = read("src/routes/_authenticated/meus-dados.tsx");
    expect(meusDados).not.toContain("lgpd_requests:${uid}");
    expect(meusDados).toContain("15_000");
  });

  it("datas geradas usam pt-BR", () => {
    expect(read("src/lib/transcriptExport.ts")).not.toContain(".toLocaleString()");
    expect(read("src/routes/_authenticated/consulta.$id.tsx")).not.toContain(".toLocaleString()");
  });
});
