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
};

// Decimal dan Date diubah menjadi teks supaya tersimpan persis di kolom JSON.
function serialize(values: Record<string, unknown> | null | undefined) {
  if (!values) return undefined;
  return JSON.parse(
    JSON.stringify(values, (_key, value) =>
      value !== null && typeof value === "object" && "toFixed" in value ? String(value) : value,
    ),
  );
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
    },
  });
}
