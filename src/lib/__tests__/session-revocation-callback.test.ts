import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Exercises the JWT refresh callback itself, because that is where a password
 * change actually revokes a session. The database and env are stubbed so the
 * callback can run without Postgres.
 */

const { dbMock } = vi.hoisted(() => ({
  dbMock: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("@/lib/env", () => ({
  env: {
    AUTH_SECRET: "test-secret-that-is-long-enough-0123456789",
    DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db",
    CRON_SECRET: "test-cron-secret",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    NODE_ENV: "test",
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn(async () => {}) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ limited: false, retryAfterSeconds: 0 })),
  recordFailedAttempt: vi.fn(async () => {}),
  clearRateLimit: vi.fn(async () => {}),
}));

import { handleJwtCallback } from "../auth";

const BEFORE_RESET = Date.UTC(2026, 0, 1, 10, 0, 0);
const AFTER_RESET = Date.UTC(2026, 0, 2, 10, 0, 0);

function mockDbUser(overrides: Record<string, unknown> = {}) {
  dbMock.user.findUnique.mockResolvedValue({
    id: "u-1",
    name: "Sara",
    email: "sara@masar.local",
    isActive: true,
    deletedAt: null,
    locale: "ar",
    passwordChangedAt: new Date(AFTER_RESET),
    role: {
      name: "Sales",
      permissions: [{ permission: { key: "sales.invoice.view" } }],
    },
    ...overrides,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDbUser();
});

describe("JWT refresh after a password change", () => {
  it("revokes a session whose token predates the password change", async () => {
    const token = { id: "u-1", pwdAt: BEFORE_RESET, refreshedAt: 0 };

    const result = await handleJwtCallback({ token });

    expect(result).toBeNull();
  });

  it("keeps a session minted by the sign-in that followed the reset", async () => {
    const token = { id: "u-1", pwdAt: AFTER_RESET, refreshedAt: 0 };

    const result = await handleJwtCallback({ token });

    expect(result).not.toBeNull();
    expect(result.permissions).toEqual(["sales.invoice.view"]);
    expect(result.role).toBe("Sales");
  });

  it("keeps a session for an account that never changed its password", async () => {
    mockDbUser({ passwordChangedAt: null });
    const token = { id: "u-1", pwdAt: 0, refreshedAt: 0 };

    const result = await handleJwtCallback({ token });

    expect(result).not.toBeNull();
  });

  it("revokes the pre-reset session of an account that never changed its password", async () => {
    mockDbUser({ passwordChangedAt: new Date(AFTER_RESET) });
    const token = { id: "u-1", pwdAt: 0, refreshedAt: 0 };

    const result = await handleJwtCallback({ token });

    expect(result).toBeNull();
  });

  it("still revokes a deactivated user", async () => {
    mockDbUser({ isActive: false });
    const token = { id: "u-1", pwdAt: AFTER_RESET, refreshedAt: 0 };

    const result = await handleJwtCallback({ token });

    expect(result).toBeNull();
  });

  it("stamps the claim on the token at sign-in", async () => {
    const token = await handleJwtCallback({
      token: {},
      user: {
        id: "u-1",
        name: "Sara",
        email: "sara@masar.local",
        role: "Sales",
        permissions: ["sales.invoice.view"],
        locale: "ar",
        passwordChangedAt: AFTER_RESET,
      },
    });

    expect(token.pwdAt).toBe(AFTER_RESET);
    expect(token.id).toBe("u-1");
  });
});
