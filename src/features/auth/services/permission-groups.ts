/**
 * Grouping for the permission matrix on the roles screen.
 *
 * The permission keys themselves come from the database (`Permission` table,
 * seeded in `prisma/seed-prod.ts`); this module only decides how they are
 * ordered and grouped for display. It never invents keys.
 */

export interface PermissionLike {
  id: string;
  key: string;
  module: string | null;
  description: string | null;
}

export interface PermissionGroup<T extends PermissionLike = PermissionLike> {
  module: string;
  permissions: T[];
}

/** Display order for the areas we know about; anything else sorts after these. */
export const PERMISSION_AREA_ORDER = [
  "system",
  "auth",
  "settings",
  "inventory",
  "crm",
  "sales",
  "purchasing",
  "accounting",
  "hr",
  "reports",
] as const;

export const FALLBACK_PERMISSION_MODULE = "general";

function normalizeModule(module: string | null | undefined): string {
  const normalized = (module ?? "").trim().toLowerCase();
  return normalized || FALLBACK_PERMISSION_MODULE;
}

function compareStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Lower rank sorts first. Unknown modules land after the known areas. */
export function permissionAreaRank(module: string | null | undefined): number {
  const index = (PERMISSION_AREA_ORDER as readonly string[]).indexOf(
    normalizeModule(module)
  );
  return index === -1 ? PERMISSION_AREA_ORDER.length : index;
}

/**
 * Groups permissions by module (area) in a stable order, sorted by area first
 * and then by permission key inside each area.
 */
export function groupPermissions<T extends PermissionLike>(
  permissions: readonly T[]
): PermissionGroup<T>[] {
  const buckets = new Map<string, T[]>();

  for (const permission of permissions) {
    const area = normalizeModule(permission.module);
    const bucket = buckets.get(area);
    if (bucket) {
      bucket.push(permission);
    } else {
      buckets.set(area, [permission]);
    }
  }

  return [...buckets.entries()]
    .map(([area, items]) => ({
      module: area,
      permissions: [...items].sort((a, b) => compareStrings(a.key, b.key)),
    }))
    .sort(
      (a, b) =>
        permissionAreaRank(a.module) - permissionAreaRank(b.module) ||
        compareStrings(a.module, b.module)
    );
}

/** The wildcard permission is the only one that behaves differently. */
export function isAdminPermissionKey(key: string): boolean {
  return key === "*";
}
