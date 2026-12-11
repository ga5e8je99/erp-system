import { describe, it, expect } from "vitest";
import {
  ADMIN_WILDCARD,
  grantsAdminAccess,
  assertCanSetActive,
  assertCanAssignRole,
  assertCanUpdateRolePermissions,
} from "../user-guards";

const ACTOR = "user-actor";
const OTHER = "user-other";

describe("User management guard rails", () => {
  describe("grantsAdminAccess", () => {
    it("only the wildcard grants admin access", () => {
      expect(grantsAdminAccess(["*"])).toBe(true);
      expect(grantsAdminAccess(["*", "sales.invoice.post"])).toBe(true);
      expect(grantsAdminAccess(["auth.user.manage"])).toBe(false);
      expect(grantsAdminAccess([])).toBe(false);
      expect(grantsAdminAccess(null)).toBe(false);
      expect(grantsAdminAccess(undefined)).toBe(false);
    });
  });

  describe("deactivate / reactivate", () => {
    it("blocks deactivating yourself even when other admins exist", () => {
      const result = assertCanSetActive({
        actorId: ACTOR,
        targetId: ACTOR,
        nextIsActive: false,
        targetHasAdminAccess: true,
        activeAdminCount: 5,
      });

      expect(result).toEqual({ ok: false, error: "CANNOT_DEACTIVATE_SELF" });
    });

    it("blocks deactivating the last remaining active admin", () => {
      const result = assertCanSetActive({
        actorId: ACTOR,
        targetId: OTHER,
        nextIsActive: false,
        targetHasAdminAccess: true,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: false, error: "LAST_ADMIN" });
    });

    it("allows deactivating an admin while another active admin remains", () => {
      const result = assertCanSetActive({
        actorId: ACTOR,
        targetId: OTHER,
        nextIsActive: false,
        targetHasAdminAccess: true,
        activeAdminCount: 2,
      });

      expect(result).toEqual({ ok: true });
    });

    it("allows deactivating a non-admin user", () => {
      const result = assertCanSetActive({
        actorId: ACTOR,
        targetId: OTHER,
        nextIsActive: false,
        targetHasAdminAccess: false,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: true });
    });

    it("always allows reactivation", () => {
      const result = assertCanSetActive({
        actorId: ACTOR,
        targetId: ACTOR,
        nextIsActive: true,
        targetHasAdminAccess: true,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: true });
    });
  });

  describe("assigning a role", () => {
    const base = {
      actorId: ACTOR,
      targetId: OTHER,
      currentRoleId: "role-sales",
      nextRoleId: "role-accountant",
      currentRoleHasAdminAccess: false,
      nextRoleHasAdminAccess: false,
      targetIsActive: true,
      activeAdminCount: 1,
    };

    it("blocks demoting yourself out of an admin role", () => {
      const result = assertCanAssignRole({
        ...base,
        targetId: ACTOR,
        currentRoleId: "role-admin",
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: false,
      });

      expect(result).toEqual({ ok: false, error: "CANNOT_DEMOTE_SELF" });
    });

    it("allows moving yourself between two admin roles", () => {
      const result = assertCanAssignRole({
        ...base,
        targetId: ACTOR,
        currentRoleId: "role-admin",
        nextRoleId: "role-super-admin",
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: true,
      });

      expect(result).toEqual({ ok: true });
    });

    it("blocks demoting the last remaining active admin", () => {
      const result = assertCanAssignRole({
        ...base,
        currentRoleId: "role-admin",
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: false,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: false, error: "LAST_ADMIN" });
    });

    it("allows demoting an admin while another active admin remains", () => {
      const result = assertCanAssignRole({
        ...base,
        currentRoleId: "role-admin",
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: false,
        activeAdminCount: 2,
      });

      expect(result).toEqual({ ok: true });
    });

    it("does not count an inactive admin as the last admin", () => {
      const result = assertCanAssignRole({
        ...base,
        currentRoleId: "role-admin",
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: false,
        targetIsActive: false,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: true });
    });

    it("allows promoting a user into an admin role", () => {
      const result = assertCanAssignRole({
        ...base,
        currentRoleHasAdminAccess: false,
        nextRoleHasAdminAccess: true,
      });

      expect(result).toEqual({ ok: true });
    });

    it("treats an unchanged role as a no-op", () => {
      const result = assertCanAssignRole({
        ...base,
        nextRoleId: base.currentRoleId,
        currentRoleHasAdminAccess: true,
        nextRoleHasAdminAccess: true,
        targetId: ACTOR,
        activeAdminCount: 1,
      });

      expect(result).toEqual({ ok: true });
    });
  });

  describe("editing a role's permissions", () => {
    it("blocks removing the wildcard from the only admin role", () => {
      const result = assertCanUpdateRolePermissions({
        roleHasAdminAccessBefore: true,
        roleHasAdminAccessAfter: false,
        otherRoleHasAdminAccess: false,
      });

      expect(result).toEqual({
        ok: false,
        error: "CANNOT_REMOVE_LAST_ADMIN_ROLE",
      });
    });

    it("allows removing the wildcard when another admin role remains", () => {
      const result = assertCanUpdateRolePermissions({
        roleHasAdminAccessBefore: true,
        roleHasAdminAccessAfter: false,
        otherRoleHasAdminAccess: true,
      });

      expect(result).toEqual({ ok: true });
    });

    it("allows keeping the wildcard while adding or removing other keys", () => {
      const result = assertCanUpdateRolePermissions({
        roleHasAdminAccessBefore: true,
        roleHasAdminAccessAfter: true,
        otherRoleHasAdminAccess: false,
      });

      expect(result).toEqual({ ok: true });
    });

    it("does not interfere with roles that never had the wildcard", () => {
      const result = assertCanUpdateRolePermissions({
        roleHasAdminAccessBefore: false,
        roleHasAdminAccessAfter: false,
        otherRoleHasAdminAccess: false,
      });

      expect(result).toEqual({ ok: true });
    });
  });

  it("uses the wildcard documented by the seed as the admin marker", () => {
    expect(ADMIN_WILDCARD).toBe("*");
  });
});
