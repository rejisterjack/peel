import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, configure } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  configure: vi.fn(
    (options: { callbacks: { jwt: (args: unknown) => Promise<unknown> } }) => ({
      handlers: {},
      options,
    }),
  ),
}));
vi.mock("next-auth", () => ({ default: configure }));
vi.mock("@/lib/db", () => ({ prisma: { user: { findUnique } } }));
vi.mock("@/lib/referrals", () => ({ REFERRAL_COOKIE: "ref" }));

describe("session identity", () => {
  beforeEach(async () => {
    findUnique.mockReset();
    await import("@/lib/auth");
  });

  function issue(provider: string) {
    const options = configure.mock.calls[0][0];
    return options.callbacks.jwt({
      token: {},
      user: {
        id: "profile-id",
        email: "tester@example.com",
        emailVerified: true,
      },
      account: { provider, providerAccountId: "provider-account-id" },
    });
  }

  it.each(["google", "github"])(
    "uses the linked database id for %s",
    async (provider) => {
      findUnique.mockResolvedValue({
        id: "peel-id",
        email: "tester@example.com",
        emailVerified: true,
      });
      await expect(issue(provider)).resolves.toMatchObject({
        sub: "peel-id",
        userId: "peel-id",
        emailVerified: true,
      });
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            oauthProvider_oauthId: {
              oauthProvider: provider,
              oauthId: "provider-account-id",
            },
          },
        }),
      );
    },
  );

  it("declines a missing or mismatched linkage", async () => {
    findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "other", email: "other@example.com" });
    await expect(issue("github")).resolves.toBeNull();
    await expect(issue("google")).resolves.toBeNull();
  });

  it("uses the already authenticated credentials identity", async () => {
    await expect(issue("credentials")).resolves.toMatchObject({
      userId: "profile-id",
      emailVerified: true,
    });
    expect(findUnique).not.toHaveBeenCalled();
  });
});
