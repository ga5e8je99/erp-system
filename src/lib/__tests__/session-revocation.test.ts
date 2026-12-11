import { describe, it, expect } from "vitest";
import {
  passwordChangedAtToEpoch,
  isSessionStale,
} from "../session-revocation";

const T1 = Date.UTC(2026, 0, 1, 10, 0, 0);
const T2 = Date.UTC(2026, 0, 2, 10, 0, 0);

describe("Session revocation after a password change", () => {
  it("keeps a session whose token matches the current password timestamp", () => {
    expect(isSessionStale(T1, T1)).toBe(false);
    expect(isSessionStale(new Date(T1), new Date(T1))).toBe(false);
  });

  it("revokes a session issued before the password changed", () => {
    expect(isSessionStale(T1, T2)).toBe(true);
  });

  it("does not revoke a session issued after the password changed", () => {
    expect(isSessionStale(T2, T1)).toBe(false);
  });

  it("keeps working for a user who has never had a password change", () => {
    expect(isSessionStale(0, null)).toBe(false);
    expect(isSessionStale(null, null)).toBe(false);
    expect(isSessionStale(undefined, undefined)).toBe(false);
  });

  it("revokes an old session once a never-changed account gets a reset", () => {
    // Token minted while passwordChangedAt was null, then an admin reset it.
    expect(isSessionStale(0, T2)).toBe(true);
  });

  it("keeps a session minted by the sign-in that follows a reset", () => {
    // authorize() stamps the token with the post-reset value.
    const tokenIssuedAfterReset = T2;
    expect(isSessionStale(tokenIssuedAfterReset, T2)).toBe(false);
  });

  it("normalises the shapes Prisma and the JWT actually hand over", () => {
    expect(passwordChangedAtToEpoch(null)).toBe(0);
    expect(passwordChangedAtToEpoch(undefined)).toBe(0);
    expect(passwordChangedAtToEpoch(new Date(T1))).toBe(T1);
    expect(passwordChangedAtToEpoch(new Date(T1).toISOString())).toBe(T1);
    expect(passwordChangedAtToEpoch(T1)).toBe(T1);
    expect(passwordChangedAtToEpoch("not-a-date")).toBe(0);
    expect(passwordChangedAtToEpoch(Number.NaN)).toBe(0);
  });

  it("treats a malformed token value as the oldest possible session", () => {
    expect(isSessionStale("garbage", T1)).toBe(true);
  });
});
