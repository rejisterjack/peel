import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashToken } from "@/lib/tokens";

const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

beforeEach(() => {
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:18102/");
  vi.stubEnv("RESEND_API_KEY", "fixture");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  send
    .mockReset()
    .mockResolvedValue({ data: { id: "test-message" }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

function lastLink(path: string) {
  const html = send.mock.calls.at(-1)![0].html as string;
  expect(html).toContain("&lt;Tester&gt; &amp; co");
  expect(html).not.toContain("<Tester>");
  const link = new URL(html.match(/href="([^"]+)"/)![1]);
  expect(link.origin).toBe("http://localhost:18102");
  expect(link.pathname).toBe(path);
  return link.searchParams.get("token")!;
}

it("sends encoded verification and reset links with escaped display names", async () => {
  const { sendVerificationEmail, sendPasswordResetEmail } =
    await import("@/lib/email");
  for (const [method, path] of [
    [sendVerificationEmail, "/verify-email"],
    [sendPasswordResetEmail, "/reset-password"],
  ] as const) {
    expect(
      (await method("fixture@example.invalid", "test&token#", "<Tester> & co"))
        .success,
    ).toBe(true);
    expect(lastLink(path)).toBe("test&token#");
  }
});

it("reports a missing provider receipt or configuration", async () => {
  const { sendVerificationEmail } = await import("@/lib/email");
  send.mockResolvedValueOnce({ data: null, error: null });
  expect(
    (await sendVerificationEmail("fixture@example.invalid", "fixture")).success,
  ).toBe(false);
  vi.stubEnv("RESEND_API_KEY", "");
  expect(
    (await sendVerificationEmail("fixture@example.invalid", "fixture")).success,
  ).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
});

// Opt in against a migrated, disposable local test database only.
describe.runIf(process.env.PEEL_ACCOUNT_INTEGRATION === "1")(
  "PostgreSQL account flow",
  () => {
    it("rolls back failed mail and consumes each successful link exactly once under contention", async () => {
      const dbUrl = new URL(process.env.DATABASE_URL!);
      expect(["127.0.0.1", "localhost"]).toContain(dbUrl.hostname);
      expect(dbUrl.pathname).toBe("/peel");
      const { prisma } = await import("@/lib/db");
      const { POST: register } = await import("@/app/api/auth/register/route");
      const { POST: verify } = await import("@/app/api/verify-email/route");
      const { POST: forgot } = await import("@/app/api/forgot-password/route");
      const { POST: reset } = await import("@/app/api/reset-password/route");
      const email = randomUUID() + "@example.invalid";
      const account = { email, name: "<Tester> & co", password: randomUUID() };
      const post = (body: unknown) =>
        new Request("http://localhost:18102/", {
          method: "POST",
          body: JSON.stringify(body),
        });
      const getUser = () =>
        prisma.user.findUnique({
          where: { email },
          include: { emailVerifications: true },
        });
      try {
        send.mockResolvedValueOnce({ error: { message: "fixture rejection" } });
        expect((await register(post(account))).status).toBe(502);
        expect(await getUser()).toBeNull();
        expect((await register(post(account))).status).toBe(201);
        const token = lastLink("/verify-email");
        expect((await getUser())?.emailVerifications[0]?.token).toBe(
          hashToken(token),
        );
        const verification = await Promise.all([
          verify(post({ token })),
          verify(post({ token })),
        ]);
        expect(verification.map((r) => r.status).sort()).toEqual([200, 400]);
        expect((await getUser())?.emailVerified).toBe(true);
        expect(
          (await forgot(post({ email: email.toUpperCase() }))).status,
        ).toBe(200);
        const resetToken = lastLink("/reset-password");
        expect((await getUser())?.resetToken).toBe(hashToken(resetToken));
        const requestReset = () =>
          reset(post({ token: resetToken, password: randomUUID() }));
        const attempts = await Promise.all([requestReset(), requestReset()]);
        expect(attempts.map((r) => r.status).sort()).toEqual([200, 400]);
        expect((await getUser())?.resetToken).toBeNull();
      } finally {
        await prisma.user.deleteMany({ where: { email } });
        await prisma.$disconnect();
      }
    }, 20000);
  },
);
