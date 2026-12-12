import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLARITY_PROJECT_ID,
  getClarityProjectId,
  isClarityAllowedPath,
  loadClarityConsent,
  saveClarityConsent,
  shouldLoadClarity,
} from "../clarity";
import { buildContentSecurityPolicy } from "../security-headers";

describe("Microsoft Clarity seguro", () => {
  it("usa o project ID público padrão e respeita sobrescrita/desligamento", () => {
    expect(DEFAULT_CLARITY_PROJECT_ID).toBe("zrns9mesqr");
    expect(getClarityProjectId({})).toBe("zrns9mesqr");
    expect(getClarityProjectId({ VITE_CLARITY_PROJECT_ID: "  " })).toBe("zrns9mesqr");
    expect(getClarityProjectId({ VITE_CLARITY_PROJECT_ID: "off" })).toBeNull();
    expect(getClarityProjectId({ VITE_CLARITY_PROJECT_ID: "x';alert(1)" })).toBeNull();
    expect(getClarityProjectId({ VITE_CLARITY_PROJECT_ID: "abc123xyz" })).toBe("abc123xyz");
  });

  it("só permite páginas públicas e Relaxar/Apoio", () => {
    for (const path of [
      "/",
      "/sobre",
      "/impacto",
      "/privacidade",
      "/apoio",
      "/relaxar",
      "/respirar",
    ]) {
      expect(isClarityAllowedPath(path)).toBe(true);
    }
  });

  it("bloqueia todas as rotas sensíveis", () => {
    for (const path of [
      "/ia",
      "/conversar",
      "/minha-fila",
      "/diario",
      "/inicio",
      "/configuracoes",
      "/meus-dados",
      "/minha-privacidade",
      "/plano-seguranca",
      "/transparencia",
      "/auth",
      "/admin",
      "/admin/biblioteca",
      "/pro/fila",
      "/pro",
      "/consulta/123",
      "/consultas",
      "/emergencia",
      "/finalizar-cadastro",
      "/seja-voluntario",
    ]) {
      expect(isClarityAllowedPath(path)).toBe(false);
    }
  });

  it("não carrega sem consentimento explícito", () => {
    expect(shouldLoadClarity({ projectId: "abc123", consent: null, pathname: "/" })).toBe(false);
    expect(shouldLoadClarity({ projectId: "abc123", consent: "denied", pathname: "/" })).toBe(
      false,
    );
    expect(shouldLoadClarity({ projectId: null, consent: "granted", pathname: "/" })).toBe(false);
    expect(shouldLoadClarity({ projectId: "abc123", consent: "granted", pathname: "/ia" })).toBe(
      false,
    );
    expect(
      shouldLoadClarity({ projectId: "abc123", consent: "granted", pathname: "/relaxar" }),
    ).toBe(true);
  });

  it("persiste e lê o consentimento", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(loadClarityConsent(storage)).toBeNull();
    saveClarityConsent("denied", storage);
    expect(loadClarityConsent(storage)).toBe("denied");
    saveClarityConsent("granted", storage);
    expect(loadClarityConsent(storage)).toBe("granted");
  });

  it("CSP libera só os domínios necessários do Clarity", () => {
    const csp = buildContentSecurityPolicy("nonce-teste");
    expect(csp).toContain("script-src 'self' 'nonce-nonce-teste' https://*.clarity.ms");
    expect(csp).toContain("https://*.clarity.ms https://c.bing.com");
    expect(csp).not.toContain("'unsafe-eval'");
  });
});
