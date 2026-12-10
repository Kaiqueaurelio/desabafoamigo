// Deterministic local avatar. The seed never leaves the browser, avoiding an
// external request (and leaking display names/user ids) for every avatar.
const PALETTES = [
  ["#b6e3f4", "#0f2a47"],
  ["#c0aede", "#34204f"],
  ["#ffdfbf", "#5b3413"],
  ["#d1f4d1", "#17452b"],
  ["#f7c8d8", "#5b1f35"],
  ["#c7d2fe", "#25275f"],
] as const;

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function initials(seed: string): string {
  const words = seed.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const value = words.map((word) => Array.from(word)[0]?.toUpperCase() ?? "").join("");
  return value || "A";
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    switch (char) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      default:
        return "&quot;";
    }
  });
}

export function avatarUrl(seed: string | null | undefined, size = 96): string {
  const safeSeed = (seed && seed.trim()) || "amigo";
  const safeSize = Math.min(512, Math.max(16, Math.round(size) || 96));
  const [background, foreground] = PALETTES[hashSeed(safeSeed) % PALETTES.length];
  const label = escapeXml(initials(safeSeed));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${safeSize}" height="${safeSize}" viewBox="0 0 96 96" role="img" aria-label="${label}"><rect width="96" height="96" rx="48" fill="${background}"/><circle cx="48" cy="38" r="17" fill="${foreground}" opacity="0.88"/><path d="M18 86c5-18 16-27 30-27s25 9 30 27" fill="${foreground}" opacity="0.88"/><text x="48" y="45" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="700" fill="${background}">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
