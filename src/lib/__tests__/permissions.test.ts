import { describe, it, expect } from "vitest";
import {
  PERMISSIONS,
  PERMISSION_KEYS,
  ADMIN_WILDCARD,
  type PermissionKey,
} from "../permissions";

describe("Permission key source of truth", () => {
  it("defines every seeded key exactly once", () => {
    const keys = PERMISSIONS.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(60);
  });

  it("exposes the same keys through PERMISSION_KEYS, in order", () => {
    expect(PERMISSION_KEYS).toEqual(PERMISSIONS.map((p) => p.key));
  });

  it("keeps the wildcard, and only the wildcard, unqualified", () => {
    const unqualified = PERMISSIONS.filter((p) => !p.key.includes(".")).map(
      (p) => p.key
    );
    expect(unqualified).toEqual([ADMIN_WILDCARD]);
  });

  it("uses dotted lower-case keys for everything else", () => {
    for (const permission of PERMISSIONS) {
      if (permission.key === ADMIN_WILDCARD) continue;
      expect(permission.key).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
    }
  });

  it("gives every permission a module and a description", () => {
    for (const permission of PERMISSIONS) {
      expect(permission.module.trim().length).toBeGreaterThan(0);
      expect(permission.description.trim().length).toBeGreaterThan(0);
    }
  });

  it("exposes the CRM keys the sales chain starts from", () => {
    const keys = PERMISSION_KEYS as readonly string[];
    expect(keys).toEqual(
      expect.arrayContaining([
        "crm.lead.view",
        "crm.lead.manage",
        "crm.opportunity.view",
        "crm.opportunity.manage",
      ])
    );
  });

  it("keeps the five purchasing keys that were missing from the old union", () => {
    const keys = PERMISSION_KEYS as readonly string[];
    expect(keys).toEqual(
      expect.arrayContaining([
        "purchasing.receipt.view",
        "purchasing.invoice.view",
        "purchasing.invoice.post",
        "purchasing.payment.view",
        "purchasing.return.manage",
      ])
    );
  });

  it("derives the union from the list, so a typo cannot compile", () => {
    // Compile-time proof: this assignment only works because the union is
    // derived from PERMISSIONS. If the escape hatch came back, the line below
    // would still compile, which is exactly what this type-level check guards.
    const real: PermissionKey = "sales.invoice.post";
    expect(real).toBe("sales.invoice.post");

    // @ts-expect-error "sales.order.create" is not a seeded permission key
    const typo: PermissionKey = "sales.order.create";
    expect(typo).toBe("sales.order.create");
  });
});
