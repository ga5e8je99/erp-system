import { describe, it, expect } from "vitest";
import {
  PERMISSION_AREA_ORDER,
  FALLBACK_PERMISSION_MODULE,
  permissionAreaRank,
  groupPermissions,
  isAdminPermissionKey,
} from "../permission-groups";

interface Perm {
  id: string;
  key: string;
  module: string | null;
  description: string | null;
}

function perm(key: string, module: string | null): Perm {
  return { id: `perm-${key}`, key, module, description: null };
}

describe("Permission grouping for the roles screen", () => {
  it("orders areas by the documented display order", () => {
    const grouped = groupPermissions([
      perm("reports.sales.view", "reports"),
      perm("sales.invoice.view", "sales"),
      perm("auth.user.manage", "auth"),
      perm("*", "system"),
      perm("inventory.product.view", "inventory"),
    ]);

    expect(grouped.map((g) => g.module)).toEqual([
      "system",
      "auth",
      "inventory",
      "sales",
      "reports",
    ]);
  });

  it("puts unknown or missing modules last, after every known area", () => {
    const grouped = groupPermissions([
      perm("custom.thing.manage", "custom"),
      perm("hr.employee.view", "hr"),
      perm("orphan.key", null),
    ]);

    expect(grouped.map((g) => g.module)).toEqual([
      "hr",
      "custom",
      FALLBACK_PERMISSION_MODULE,
    ]);
    expect(permissionAreaRank("custom")).toBe(PERMISSION_AREA_ORDER.length);
  });

  it("sorts permission keys alphabetically inside an area", () => {
    const grouped = groupPermissions([
      perm("sales.payment.create", "sales"),
      perm("sales.customer.view", "sales"),
      perm("sales.invoice.post", "sales"),
    ]);

    expect(grouped).toHaveLength(1);
    expect(grouped[0].permissions.map((p) => p.key)).toEqual([
      "sales.customer.view",
      "sales.invoice.post",
      "sales.payment.create",
    ]);
  });

  it("keeps every permission exactly once", () => {
    const input = [
      perm("*", "system"),
      perm("auth.user.manage", "auth"),
      perm("auth.role.manage", "auth"),
      perm("hr.payroll.manage", "hr"),
    ];

    const grouped = groupPermissions(input);
    const flattened = grouped.flatMap((g) => g.permissions.map((p) => p.key));

    expect(flattened).toHaveLength(input.length);
    expect(new Set(flattened)).toEqual(new Set(input.map((p) => p.key)));
  });

  it("does not mutate the input array", () => {
    const input = [
      perm("sales.order.view", "sales"),
      perm("sales.customer.view", "sales"),
    ];
    const snapshot = input.map((p) => p.key);

    groupPermissions(input);

    expect(input.map((p) => p.key)).toEqual(snapshot);
  });

  it("normalises module casing and whitespace", () => {
    const grouped = groupPermissions([
      perm("sales.order.view", " Sales "),
      perm("sales.customer.view", "sales"),
    ]);

    expect(grouped).toHaveLength(1);
    expect(grouped[0].module).toBe("sales");
    expect(grouped[0].permissions).toHaveLength(2);
  });

  it("returns an empty list when there are no permissions", () => {
    expect(groupPermissions([])).toEqual([]);
  });

  it("flags only the wildcard as an admin permission", () => {
    expect(isAdminPermissionKey("*")).toBe(true);
    expect(isAdminPermissionKey("auth.role.manage")).toBe(false);
  });
});
