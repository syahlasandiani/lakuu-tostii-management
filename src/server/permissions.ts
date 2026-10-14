import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { BusinessError } from "@/server/errors";

export function isSuperAdmin(user: UserContext) {
  return user.role === "super_admin";
}

export function assertSuperAdmin(user: UserContext) {
  if (!isSuperAdmin(user)) throw new BusinessError("UNAUTHORIZED");
}

// Super Admin boleh semua gudang; admin outlet hanya gudang usahanya.
export function assertWarehouseAccess(user: UserContext, warehouseId: number) {
  if (isSuperAdmin(user)) return;
  if (user.warehouseId !== warehouseId) throw new BusinessError("UNAUTHORIZED");
}
