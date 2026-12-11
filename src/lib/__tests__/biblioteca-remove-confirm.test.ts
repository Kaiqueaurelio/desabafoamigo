import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Admin Biblioteca — confirmação de exclusão", () => {
  const source = readFileSync(join(process.cwd(), "src/routes/admin.biblioteca.tsx"), "utf8");
  // Ignora comentários ao procurar a chamada nativa.
  const code = source
    .split("\n")
    .filter((line) => !line.trim().startsWith("*"))
    .join("\n");

  it("não usa o confirm() nativo do navegador", () => {
    expect(code).not.toMatch(/(?<![A-Za-z])confirm\(/);
    expect(code).not.toContain("window.confirm");
  });

  it("usa diálogo próprio acessível com Cancelar/Excluir nas três abas", () => {
    expect(source).toContain('from "@/components/ui/alert-dialog"');
    expect(source).toContain("function RemoveConfirmDialog");
    expect(source).toContain("<AlertDialogCancel");
    expect(source).toContain("Cancelar");
    expect(source).toContain('"Excluir"');
    // Áudios, frases e imagens abrem o diálogo em vez de excluir direto.
    expect(source.match(/onRemove=\{\(\) => setRemoving\(r\)\}/g)).toHaveLength(3);
    expect(source.match(/<RemoveConfirmDialog/g)).toHaveLength(3);
  });

  it("só exclui após a confirmação no diálogo", () => {
    expect(source.match(/async function confirmRemove\(\)/g)).toHaveLength(3);
    expect(source).toContain('.from("library_audios").delete()');
    expect(source).toContain('.from("library_phrases").delete()');
    expect(source).toContain('.from("library_images").delete()');
  });
});
