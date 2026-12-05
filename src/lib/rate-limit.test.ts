import { beforeEach, describe, expect, it } from "vitest";
import { enforceRateLimit, resetRateLimitsForTests } from "./rate-limit";

describe("enforceRateLimit", () => {
  beforeEach(() => resetRateLimitsForTests());

  it("aplica quota menor para convidado", () => {
    const guest = { userId: "guest", isAnonymous: true };
    enforceRateLimit(guest, "ai", { limit: 3, anonymousLimit: 1 });
    expect(() => enforceRateLimit(guest, "ai", { limit: 3, anonymousLimit: 1 })).toThrow(
      "Muitas solicitações",
    );
  });

  it("separa usuários e buckets", () => {
    enforceRateLimit({ userId: "a" }, "ai", { limit: 1 });
    expect(() => enforceRateLimit({ userId: "b" }, "ai", { limit: 1 })).not.toThrow();
    expect(() => enforceRateLimit({ userId: "a" }, "voice", { limit: 1 })).not.toThrow();
  });
});
