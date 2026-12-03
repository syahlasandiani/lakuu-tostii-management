import "server-only";

import type { AuditAction } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";

type AuditInput = {
  tableName: string;
  recordId: string | number;
  action: AuditAction;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
  userId: number | null;
  // Outlet yang bersangkutan; log ini lalu tampil di Riwayat Aktivitas admin outlet itu.
  warehouseId?: number | null;
};

const snakeCase = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
// Kunci yang mengandung kata sandi, hash, atau token selalu dibuang (spesifikasi 3.18).
const SECRET_KEY = /password|hash|token/i;

// Isi JSON log (spesifikasi 3.18): nama kolom gaya database (snake_case), desimal sebagai teks,
// tanggal tetap seperti dikirim pemanggil (tanggal bisnis "YYYY-MM-DD").
function serialize(values: Record<string, unknown> | null | undefined): object | undefined {
  if (!values) return undefined;
  const plain = JSON.parse(
    JSON.stringify(values, (_key, value) =>
      value !== null && typeof value === "object" && "toFixed" in value ? String(value) : value,
    ),
  );
  const convert = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(convert);
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SECRET_KEY.test(key))
        .map(([key, inner]) => [snakeCase(key), convert(inner)]),
    );
  };
  return convert(plain) as object;
}

// Dipanggil di dalam transaksi yang sama dengan perubahan datanya.
export async function writeAudit(tx: Tx, input: AuditInput) {
  await tx.auditLog.create({
    data: {
      tableName: input.tableName,
      recordId: String(input.recordId),
      action: input.action,
      oldValues: serialize(input.oldValues),
      newValues: serialize(input.newValues),
      reason: input.reason ?? null,
      changedById: input.userId,
      warehouseId: input.warehouseId ?? null,
    },
  });
}
