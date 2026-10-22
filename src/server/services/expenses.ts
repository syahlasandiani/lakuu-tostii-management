import "server-only";

import type { ExpenseCategory } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { fromDbDate, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ExpenseInput = {
  date: DateKey;
  warehouseId: number;
  category: ExpenseCategory;
  description: string | null;
  amount: string;
  paidById: number;
};

// Biaya operasional per outlet (spesifikasi KF-20, 5.9): dicatat Super Admin tanpa nota,
// nominal bulat lebih dari 0, tidak masuk reimburse.
async function validate(tx: Tx, input: ExpenseInput) {
  if (!/^[1-9]\d{0,12}$/.test(input.amount)) throw new BusinessError("INVALID_AMOUNT");
  if (input.category === "other" && !input.description?.trim()) {
    throw new BusinessError("EXPENSE_DESCRIPTION_REQUIRED");
  }
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  const outlet = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!outlet || outlet.type !== "outlet")
    throw new BusinessError("NOT_OUTLET", "Biaya operasional hanya untuk outlet.");
  const payer = await tx.user.findUnique({ where: { id: input.paidById } });
  if (!payer || payer.role !== "super_admin") throw new BusinessError("INVALID_PAYER");
}

const fields = (input: ExpenseInput) => ({
  date: toDbDate(input.date),
  warehouseId: input.warehouseId,
  category: input.category,
  description: input.description?.trim() || null,
  amount: input.amount,
  paidById: input.paidById,
});

export async function createExpense(tx: Tx, user: UserContext, input: ExpenseInput) {
  assertSuperAdmin(user);
  await validate(tx, input);
  const row = await tx.operatingExpense.create({
    data: { ...fields(input), createdById: user.userId },
  });
  await writeAudit(tx, {
    tableName: "operating_expenses",
    recordId: row.id,
    action: "create",
    newValues: input,
    userId: user.userId,
  });
  return row;
}

async function loadEditable(tx: Tx, user: UserContext, expenseId: number) {
  assertSuperAdmin(user);
  const before = await tx.operatingExpense.findUnique({ where: { id: expenseId } });
  if (!before) throw new BusinessError("NOT_FOUND");
  if (await isMonthClosed(tx, fromDbDate(before.date))) throw new BusinessError("MONTH_CLOSED");
  return before;
}

const snapshot = (row: {
  date: Date;
  warehouseId: number;
  category: string;
  description: string | null;
  amount: { toString(): string };
  paidById: number;
}) => ({
  date: fromDbDate(row.date),
  warehouseId: row.warehouseId,
  category: row.category,
  description: row.description,
  amount: row.amount.toString(),
  paidById: row.paidById,
});

// Ubah tanpa alasan (spesifikasi 3.13), tetap tercatat di log; alasan yang diisi ikut disimpan.
// Simpan tanpa perubahan tidak menulis log.
export async function updateExpense(
  tx: Tx,
  user: UserContext,
  expenseId: number,
  input: ExpenseInput,
  reason = "",
) {
  const before = await loadEditable(tx, user, expenseId);
  await validate(tx, input);
  const old = snapshot(before);
  const next = {
    ...fields(input),
    date: input.date,
    description: input.description?.trim() || null,
  };
  if (JSON.stringify(old) === JSON.stringify({ ...next })) return false;
  await tx.operatingExpense.update({ where: { id: expenseId }, data: fields(input) });
  await writeAudit(tx, {
    tableName: "operating_expenses",
    recordId: expenseId,
    action: "update",
    oldValues: old,
    newValues: next,
    reason: reason.trim() || null,
    userId: user.userId,
  });
  return true;
}

// Hapus wajib alasan.
export async function deleteExpense(tx: Tx, user: UserContext, expenseId: number, reason: string) {
  if (reason.trim().length < 3) throw new BusinessError("REASON_REQUIRED");
  const before = await loadEditable(tx, user, expenseId);
  await tx.operatingExpense.delete({ where: { id: expenseId } });
  await writeAudit(tx, {
    tableName: "operating_expenses",
    recordId: expenseId,
    action: "delete",
    oldValues: snapshot(before),
    reason: reason.trim(),
    userId: user.userId,
  });
}

export async function listExpenses(
  tx: Tx,
  user: UserContext,
  range: { from: DateKey; to: DateKey; warehouseId?: number },
) {
  assertSuperAdmin(user);
  const rows = await tx.operatingExpense.findMany({
    where: {
      date: { gte: toDbDate(range.from), lte: toDbDate(range.to) },
      ...(range.warehouseId ? { warehouseId: range.warehouseId } : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: { warehouse: { select: { name: true } }, paidBy: { select: { name: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    date: fromDbDate(row.date),
    warehouseId: row.warehouseId,
    outlet: row.warehouse.name,
    category: row.category,
    description: row.description,
    amount: row.amount.toString(),
    paidById: row.paidById,
    paidBy: row.paidBy.name,
  }));
}
