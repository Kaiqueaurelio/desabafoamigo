import { describe, expect, it } from "vitest";
import { buildRateLimitChecks, clientIpFromHeaders, effectiveUserLimit } from "./rate-limit";

describe("rate limit persistente (lote 6)", () => {
  it("aplica cota menor para convidado", () => {
    expect(effectiveUserLimit({ userId: "g", isAnonymous: true }, { limit: 30 })).toBe(10);
    expect(
      effectiveUserLimit({ userId: "g", isAnonymous: true }, { limit: 30, anonymousLimit: 2 }),
    ).toBe(2);
    expect(effectiveUserLimit({ userId: "u" }, { limit: 30, anonymousLimit: 2 })).toBe(30);
  });

  it("monta cotas de usuário, IP (hash) e global com custo ponderado", async () => {
    const checks = await buildRateLimitChecks(
      { userId: "user-1", isAnonymous: true },
      "ai-chat",
      { limit: 90, anonymousLimit: 30, cost: 5 },
      "203.0.113.10",
    );
    expect(checks).toHaveLength(3);
    expect(checks[0]).toMatchObject({ subject: "user:user-1", limit: 30, cost: 5 });
    // IP nunca vai cru ao banco e a cota de IP do anônimo é 2× a de convidado:
    // conta anônima nova do mesmo IP não zera a cota.
    expect(checks[1].subject).toMatch(/^ip:[0-9a-f]{32}$/);
    expect(checks[1].subject).not.toContain("203.0.113.10");
    expect(checks[1].limit).toBe(60);
    expect(checks[2]).toMatchObject({ subject: "global", limit: 1800 });
  });

  it("sem IP, valem usuário e global", async () => {
    const checks = await buildRateLimitChecks({ userId: "u" }, "voice-tts", { limit: 30 }, null);
    expect(checks.map((c) => c.subject)).toEqual(["user:u", "global"]);
  });

  it("extrai IP preferindo header da borda e descarta lixo", () => {
    expect(
      clientIpFromHeaders(
        new Headers({
          "cf-connecting-ip": "198.51.100.7",
          "x-forwarded-for": "203.0.113.1, 10.0.0.1",
        }),
      ),
    ).toBe("198.51.100.7");
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.1, 10.0.0.1" }))).toBe(
      "203.0.113.1",
    );
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "not-an-ip;drop" }))).toBeNull();
    expect(clientIpFromHeaders(new Headers())).toBeNull();
  });
});
