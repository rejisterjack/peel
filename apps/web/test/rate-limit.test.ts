import { afterEach, describe, expect, it, vi } from "vitest";

const { limit, created } = vi.hoisted(() => ({
  limit: vi.fn(),
  created: vi.fn(),
}));
vi.mock("@upstash/redis", () => ({ Redis: class {} }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = (count: number, duration: string) => ({
      count,
      duration,
    });
    constructor(options: unknown) {
      created(options);
    }
    limit = limit;
  },
}));
afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const request = (ip: string) =>
  new Request("http://localhost/", { headers: { "x-forwarded-for": ip } });
const policy = { limit: 1, windowSeconds: 60, identifierSuffix: "reset" };
async function setup(managed: boolean) {
  vi.stubEnv(
    "UPSTASH_REDIS_REST_URL",
    managed ? "https://example.invalid" : "",
  );
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", managed ? "fixture" : "");
  return (await import("@/lib/rate-limit")).enforceRateLimit;
}

describe("account rate limits", () => {
  it("shares an account quota across IPs while keeping other policies independent", async () => {
    const enforce = await setup(false);
    const account = { ...policy, accountKey: "user-a" };
    expect(await enforce(request("a"), account)).toBeNull();
    const blocked = await enforce(request("b"), account);
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(
      await enforce(request("b"), { ...account, windowSeconds: 3600 }),
    ).toBeNull();
    expect(
      await enforce(request("b"), { ...account, accountKey: "user-b" }),
    ).toBeNull();
  });
  it("allocates independent managed windows and returns the provider reset", async () => {
    const enforce = await setup(true);
    const reset = Date.now() + 9000;
    limit
      .mockResolvedValueOnce({ success: true, remaining: 0, reset })
      .mockResolvedValueOnce({ success: false, remaining: 0, reset });
    expect(await enforce(request("a"), policy)).toBeNull();
    const response = await enforce(request("a"), {
      ...policy,
      windowSeconds: 3600,
    });
    expect(response?.status).toBe(429);
    expect(response?.headers.get("X-RateLimit-Reset")).toBe(
      String(Math.floor(reset / 1000)),
    );
    expect(created.mock.calls.map(([o]) => o.prefix)).toEqual([
      "fdh:1:60",
      "fdh:1:3600",
    ]);
  });
  it("returns retryable unavailability on timeout or remote errors", async () => {
    const enforce = await setup(true);
    limit
      .mockResolvedValueOnce({ success: true, reason: "timeout" })
      .mockRejectedValueOnce(new Error("provider error"));
    for (let i = 0; i < 2; i++) {
      const unavailable = await enforce(request("a"), policy);
      expect(unavailable?.status).toBe(503);
      expect(unavailable?.headers.get("Retry-After")).toBe("30");
    }
  });
});
