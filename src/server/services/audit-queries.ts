import "server-only";

import type { AuditAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { nextDateKey, zonedDateTime, type DateKey } from "@/server/time";

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilter = {
  table?: string;
  action?: AuditAction;
  userId?: number;
  from?: DateKey;
  to?: DateKey;
  page?: number;
};

// Riwayat Aktivitas (spesifikasi KF-47): semua log, terbaru dulu, dengan saringan.
export async function listAuditLogs(tx: Tx, user: UserContext, filter: AuditFilter) {
  assertSuperAdmin(user);
  const page = Math.max(1, filter.page ?? 1);
  const where = {
    ...(filter.table ? { tableName: filter.table } : {}),
    ...(filter.action ? { action: filter.action } : {}),
    ...(filter.userId ? { changedById: filter.userId } : {}),
    ...(filter.from || filter.to
      ? {
          changedAt: {
            ...(filter.from ? { gte: zonedDateTime(filter.from, "00:00") } : {}),
            ...(filter.to ? { lt: zonedDateTime(nextDateKey(filter.to), "00:00") } : {}),
          },
        }
      : {}),
  };
  const total = await tx.auditLog.count({ where });
  const rows = await tx.auditLog.findMany({
    where,
    orderBy: { id: "desc" },
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
    include: { changedBy: { select: { name: true } } },
  });
  const tables = await tx.auditLog.findMany({
    distinct: ["tableName"],
    select: { tableName: true },
    orderBy: { tableName: "asc" },
  });
  const users = await tx.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return {
    page,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    total,
    tables: tables.map((row) => row.tableName),
    users,
    rows: rows.map((row) => ({
      id: row.id,
      tableName: row.tableName,
      recordId: row.recordId,
      action: row.action,
      oldValues: row.oldValues,
      newValues: row.newValues,
      reason: row.reason,
      changedBy: row.changedBy?.name ?? "Sistem",
      changedAt: row.changedAt.toISOString(),
    })),
  };
}

export type AuditLogPage = Awaited<ReturnType<typeof listAuditLogs>>;
