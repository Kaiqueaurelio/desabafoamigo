// Deterministic local avatar. The seed never leaves the browser, avoiding an
// external request (and leaking display names/user ids) for every avatar.
// Sem iniciais: um coração acolhedor nas cores do logo do Desabafo Amigo,
// com variação suave de paleta por apelido para diferenciar as pessoas.
const PALETTES = [
  ["#e6def5", "#403060", "#e08090"],
  ["#f7dbe2", "#7a2e4a", "#b0a0d0"],
  ["#ddd2f2", "#34204f", "#e08090"],
  ["#f3e3ec", "#5b2a4a", "#c0a0d0"],
  ["#e9e2f7", "#403060", "#d96b84"],
  ["#f9e2e2", "#6d2b3f", "#a58fd0"],
] as const;

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Coração (mesmo desenho do ícone Heart) centrado no círculo.
const HEART_PATH =
  "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z";

export function avatarUrl(seed: string | null | undefined, size = 96): string {
  const safeSeed = (seed && seed.trim()) || "amigo";
  const safeSize = Math.min(512, Math.max(16, Math.round(size) || 96));
  const [background, foreground, accent] = PALETTES[hashSeed(safeSeed) % PALETTES.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${safeSize}" height="${safeSize}" viewBox="0 0 96 96" role="img" aria-label="Desabafo Amigo">` +
    `<rect width="96" height="96" rx="48" fill="${background}"/>` +
    `<g transform="translate(21.6 20) scale(2.2)"><path d="${HEART_PATH}" fill="${foreground}"/></g>` +
    `<g transform="translate(36 33.5) scale(1)"><path d="${HEART_PATH}" fill="${accent}"/></g>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
