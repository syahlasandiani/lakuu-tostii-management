import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { fromDbDate, monthFromParam, todayKey, toDbDate, type DateKey } from "@/server/time";

// Reimburse (spesifikasi 5.5, KF-44): pembelian dikelompokkan per penalang per bulan. Saat ditandai
// dibayar, total dan tanggal disimpan permanen dan pembeliannya terkunci. Pembatalan wajib alasan
// dan membuka kembali pembeliannya. Nominal yang dipakai adalah nominal nota, bukan harga master.

const receiptTotal = (receipts: { amount: Prisma.Decimal }[]) =>
  receipts.reduce((sum, receipt) => sum.add(receipt.amount), new Prisma.Decimal(0));

export async function getReimbursementMonth(tx: Tx, user: UserContext, month: string) {
  assertSuperAdmin(user);
  const { from, to, label } = monthFromParam(month);
  const payers = await tx.user.findMany({
    where: { role: "super_admin" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const purchases = await tx.purchase.findMany({
    where: { date: { gte: toDbDate(from), lte: toDbDate(to) } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
    include: {
      receipts: { select: { amount: true } },
      items: { select: { item: { select: { name: true } } } },
      reimbursement: { select: { id: true, paidOn: true } },
    },
  });
  const payments = await tx.reimbursement.findMany({
    where: { month: toDbDate(from) },
    orderBy: { id: "asc" },
    include: { purchases: { select: { id: true } } },
  });

  return {
    month: from.slice(0, 7),
    label,
    payers: payers.map((payer) => {
      const own = purchases.filter((purchase) => purchase.paidById === payer.id);
      const rows = own.map((purchase) => ({
        id: purchase.id,
        date: fromDbDate(purchase.date),
        items: purchase.items.map((line) => line.item.name).join(", "),
        amount: receiptTotal(purchase.receipts).toString(),
        paid: purchase.reimbursement
          ? {
              reimbursementId: purchase.reimbursement.id,
              paidOn: fromDbDate(purchase.reimbursement.paidOn),
            }
          : null,
      }));
      const unpaid = rows.filter((row) => !row.paid);
      return {
        id: payer.id,
        name: payer.name,
        purchases: rows,
        unpaidTotal: unpaid
          .reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0))
          .toString(),
        payments: payments
          .filter((payment) => payment.payeeId === payer.id)
          .map((payment) => ({
            id: payment.id,
            paidOn: fromDbDate(payment.paidOn),
            total: payment.total.toString(),
            note: payment.note,
            cancelled: payment.cancelledAt !== null,
            purchaseCount: payment.purchases.length,
          })),
      };
    }),
  };
}

export async function markReimbursed(
  tx: Tx,
  user: UserContext,
  input: {
    payeeId: number;
    month: string;
    purchaseIds: number[];
    paidOn: DateKey;
    note: string | null;
  },
) {
  assertSuperAdmin(user);
  if (input.paidOn > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.paidOn)) throw new BusinessError("MONTH_CLOSED");
  const { from, to } = monthFromParam(input.month);
  if (input.purchaseIds.length === 0) throw new BusinessError("NOTHING_TO_REIMBURSE");
  const purchases = await tx.purchase.findMany({
    where: { id: { in: input.purchaseIds } },
    include: { receipts: { select: { amount: true } } },
  });
  const valid =
    purchases.length === new Set(input.purchaseIds).size &&
    purchases.every(
      (purchase) =>
        purchase.paidById === input.payeeId &&
        purchase.reimbursementId === null &&
        fromDbDate(purchase.date) >= from &&
        fromDbDate(purchase.date) <= to,
    );
  if (!valid)
    throw new BusinessError(
      "NOTHING_TO_REIMBURSE",
      "Pembelian harus milik orang ini dan belum dibayar.",
    );

  const total = purchases.reduce(
    (sum, purchase) => sum.add(receiptTotal(purchase.receipts)),
    new Prisma.Decimal(0),
  );
  const payment = await tx.reimbursement.create({
    data: {
      payeeId: input.payeeId,
      month: toDbDate(from),
      paidOn: toDbDate(input.paidOn),
      total,
      note: input.note?.trim() || null,
    },
  });
  // Hanya pembelian yang masih kosong yang diambil, supaya dua pembayaran bersamaan tidak tumpang tindih.
  const updated = await tx.purchase.updateMany({
    where: { id: { in: input.purchaseIds }, reimbursementId: null },
    data: { reimbursementId: payment.id },
  });
  // Dua pembayaran bersamaan atas pembelian yang sama tidak bisa sama-sama lolos.
  if (updated.count !== purchases.length) throw new BusinessError("REIMBURSE_CONFLICT");
  await writeAudit(tx, {
    tableName: "reimbursements",
    recordId: payment.id,
    action: "create",
    newValues: { ...input, total: total.toString() },
    userId: user.userId,
  });
  return payment;
}

export async function cancelReimbursement(
  tx: Tx,
  user: UserContext,
  reimbursementId: number,
  reason: string,
) {
  assertSuperAdmin(user);
  if (reason.trim().length < 3) throw new BusinessError("REASON_REQUIRED");
  const payment = await tx.reimbursement.findUnique({
    where: { id: reimbursementId },
    include: { purchases: { select: { id: true } } },
  });
  if (!payment) throw new BusinessError("NOT_FOUND");
  if (payment.cancelledAt) throw new BusinessError("REIMBURSEMENT_CANCELLED");
  if (await isMonthClosed(tx, fromDbDate(payment.paidOn))) throw new BusinessError("MONTH_CLOSED");
  await tx.purchase.updateMany({
    where: { reimbursementId },
    data: { reimbursementId: null },
  });
  await tx.reimbursement.update({
    where: { id: reimbursementId },
    data: { cancelledAt: new Date() },
  });
  await writeAudit(tx, {
    tableName: "reimbursements",
    recordId: reimbursementId,
    action: "update",
    oldValues: {
      total: payment.total.toString(),
      paidOn: fromDbDate(payment.paidOn),
      purchaseIds: payment.purchases.map((purchase) => purchase.id),
    },
    reason: reason.trim(),
    userId: user.userId,
  });
}
