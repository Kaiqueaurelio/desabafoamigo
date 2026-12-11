/**
 * Stub para as dependências opcionais do jsPDF (html2canvas, DOMPurify,
 * canvg), resolvidas via alias em vite.config.ts (lote 7).
 *
 * O app só usa jsPDF para gerar PDF de texto (transcriptExport.ts, já
 * via dynamic import). Sem o alias, o bundler emitia os chunks dessas
 * libs (~379 KB raw) mesmo sem nenhum uso de HTML→PDF/SVG→PDF.
 * Se um dia `doc.html()` ou `addSvgAsImage()` forem necessários,
 * remova os aliases em vite.config.ts e instale as libs de verdade.
 */
function unavailable(): never {
  throw new Error(
    "Recurso HTML/SVG do jsPDF indisponível: dependência opcional removida do bundle (ver src/lib/jspdf-optional-dep-stub.ts).",
  );
}

const stub = Object.assign(unavailable, {
  sanitize: unavailable,
  fromString: unavailable,
});

export default stub;
