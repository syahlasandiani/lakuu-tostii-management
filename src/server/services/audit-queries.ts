import "server-only";
import { DEFAULT_PAGE_SIZE } from "@/components/shared/page-size";

import type { AuditAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { isRoutineAudit } from "@/features/audit/lib/describe";
import { BusinessError } from "@/server/errors";
import { isSuperAdmin } from "@/server/permissions";
import { nextDateKey, zonedDateTime, type DateKey } from "@/server/time";

export type AuditFilter = {
  table?: string;
  action?: AuditAction;
  userId?: number;
  from?: DateKey;
  to?: DateKey;
  page?: number;
  // Jumlah baris per halaman (10, 25, atau 50); bawaan 25.
  pageSize?: number;
};

// Jenis data yang tampil di Riwayat Aktivitas admin outlet: semuanya tanpa harga atau nilai rupiah
// (pembelian, harga, akun, dan data master tidak ikut).
export const OUTLET_AUDIT_TABLES = [
  "count_sessions",
  "stock_counts",
  "shipments",
  "stock_requests",
  "waste_records",
];

// Riwayat Aktivitas (spesifikasi KF-47): log terbaru dulu, dengan saringan. Super Admin melihat
// semua log. Admin outlet hanya melihat log yang menyangkut outletnya (rekap stok, kiriman, dan
// permintaan stok), oleh siapa pun, termasuk tindakan Super Admin atas outlet itu.
export async function listAuditLogs(tx: Tx, user: UserContext, filter: AuditFilter) {
  if (!isSuperAdmin(user) && !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  const scope = isSuperAdmin(user)
    ? {}
    : { warehouseId: user.warehouseId!, tableName: { in: OUTLET_AUDIT_TABLES } };
  // Log rutin (ganti kata sandi sendiri) tidak ditampilkan; isinya hanya bisa dikenali di aplikasi.
  const accountUpdates = await tx.auditLog.findMany({
    where: { tableName: "users", action: "update" },
    select: {
      id: true,
      tableName: true,
      recordId: true,
      action: true,
      oldValues: true,
      newValues: true,
      changedById: true,
    },
  });
  const hidden = accountUpdates.filter(isRoutineAudit).map((row) => row.id);
  const where = {
    ...scope,
    ...(hidden.length > 0 ? { id: { notIn: hidden } } : {}),
    ...(filter.table && (isSuperAdmin(user) || OUTLET_AUDIT_TABLES.includes(filter.table))
      ? { tableName: filter.table }
      : {}),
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
  const pageSize = filter.pageSize ?? DEFAULT_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // Nomor halaman di luar jangkauan (alamat lama atau diketik) jatuh ke halaman terakhir.
  const page = Math.min(pages, Math.max(1, filter.page ?? 1));
  const rows = await tx.auditLog.findMany({
    where,
    orderBy: { id: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      changedBy: { select: { name: true, role: true, warehouse: { select: { name: true } } } },
    },
  });
  const tables = await tx.auditLog.findMany({
    where: scope,
    distinct: ["tableName"],
    select: { tableName: true },
    orderBy: { tableName: "asc" },
  });
  // Saringan Pengguna hanya memuat orang yang pernah tercatat di riwayat (untuk admin outlet: di
  // riwayat outletnya), supaya pilihan yang hasilnya pasti kosong tidak ikut.
  const users = await tx.user.findMany({
    where: { auditLogs: { some: scope } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return {
    page,
    pages,
    pageSize,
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
      changedById: row.changedById,
      warehouseId: row.warehouseId,
      changedBy: row.changedBy?.name ?? "Sistem",
      // Peran di bawah nama pengguna: "Super Admin", nama outletnya ("Tostii"), atau "Otomatis".
      changedByRole: !row.changedBy
        ? "Otomatis"
        : row.changedBy.role === "super_admin"
          ? "Super Admin"
          : (row.changedBy.warehouse?.name ?? "Admin outlet"),
      changedAt: row.changedAt.toISOString(),
    })),
  };
}

export type AuditLogPage = Awaited<ReturnType<typeof listAuditLogs>>;
