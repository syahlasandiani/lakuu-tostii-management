import "server-only";

import { Prisma, type EmployeeType } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { workedHours } from "@/server/services/attendance";
import { clockKey, fromDbDate, monthStartKey, toDbDate, type DateKey } from "@/server/time";

// Gaji dan insentif tidak pernah disimpan; dihitung dari absensi, pemasukan, dan tarif yang
// berlaku pada tanggalnya, jadi ikut berubah bila datanya dikoreksi (spesifikasi 5.8).

export type PayRateRow = {
  effectiveFrom: DateKey;
  permanentRate: Prisma.Decimal;
  internRate: Prisma.Decimal;
  incentive: Prisma.Decimal;
  incentiveThreshold: Prisma.Decimal;
};

// Upah dan insentif satu hari. Tanpa tarif yang berlaku: semuanya 0.
//   upah harian = (jam keluar − jam masuk) × tarif per jam sesuai tipe karyawan
//   insentif    = untuk karyawan tetap yang masuk, bila pemasukan outletnya hari itu ≥ batas
export function dailyPay(input: {
  hours: number;
  type: EmployeeType;
  rate: PayRateRow | null;
  outletRevenue: Prisma.Decimal | number | string;
}) {
  if (!input.rate) return { wage: new Prisma.Decimal(0), incentive: new Prisma.Decimal(0) };
  const hourly = input.type === "permanent" ? input.rate.permanentRate : input.rate.internRate;
  const qualifies =
    input.type === "permanent" &&
    new Prisma.Decimal(input.outletRevenue).greaterThanOrEqualTo(input.rate.incentiveThreshold);
  return {
    wage: hourly.mul(input.hours),
    incentive: qualifies ? input.rate.incentive : new Prisma.Decimal(0),
  };
}

export async function listPayRates(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const rows = await tx.payRate.findMany({ orderBy: { effectiveFrom: "desc" } });
  return rows.map((row) => ({
    effectiveFrom: fromDbDate(row.effectiveFrom),
    permanentRate: row.permanentRate.toString(),
    internRate: row.internRate.toString(),
    incentive: row.incentive.toString(),
    incentiveThreshold: row.incentiveThreshold.toString(),
  }));
}

// Tarif baru selalu baris baru; tarif lama tidak ditimpa.
export async function addPayRate(
  tx: Tx,
  user: UserContext,
  input: {
    effectiveFrom: DateKey;
    permanentRate: string;
    internRate: string;
    incentive: string;
    incentiveThreshold: string;
  },
) {
  assertSuperAdmin(user);
  for (const value of [
    input.permanentRate,
    input.internRate,
    input.incentive,
    input.incentiveThreshold,
  ]) {
    if (!/^\d{1,13}$/.test(value)) throw new BusinessError("INVALID_AMOUNT");
  }
  if (await isMonthClosed(tx, input.effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");
  const taken = await tx.payRate.findUnique({
    where: { effectiveFrom: toDbDate(input.effectiveFrom) },
  });
  if (taken) throw new BusinessError("PAY_RATE_DATE_TAKEN");
  const row = await tx.payRate.create({
    data: { ...input, effectiveFrom: toDbDate(input.effectiveFrom) },
  });
  await writeAudit(tx, {
    tableName: "pay_rates",
    recordId: row.id,
    action: "create",
    newValues: input,
    userId: user.userId,
  });
}

type PayRateInput = {
  effectiveFrom: DateKey;
  permanentRate: string;
  internRate: string;
  incentive: string;
  incentiveThreshold: string;
};

// Tarif berlaku dari tanggalnya sampai sehari sebelum tarif berikutnya. Tarif yang rentangnya
// menyentuh bulan yang sudah diakhiri tidak boleh diubah, supaya laporan final tidak bergeser.
async function assertRateEditable(tx: Tx, effectiveFrom: Date) {
  const next = await tx.payRate.findFirst({
    where: { effectiveFrom: { gt: effectiveFrom } },
    orderBy: { effectiveFrom: "asc" },
    select: { effectiveFrom: true },
  });
  const fromMonth = toDbDate(monthStartKey(fromDbDate(effectiveFrom)));
  const closed = await tx.period.count({
    where: {
      status: "closed",
      month: { gte: fromMonth, ...(next ? { lt: next.effectiveFrom } : {}) },
    },
  });
  if (closed > 0) throw new BusinessError("PAY_RATE_LOCKED");
}

// Mengubah tarif yang salah ketik (termasuk tanggal berlakunya).
export async function updatePayRate(
  tx: Tx,
  user: UserContext,
  input: PayRateInput & { originalFrom: DateKey },
) {
  assertSuperAdmin(user);
  const { originalFrom, ...data } = input;
  for (const value of [
    data.permanentRate,
    data.internRate,
    data.incentive,
    data.incentiveThreshold,
  ]) {
    if (!/^\d{1,13}$/.test(value)) throw new BusinessError("INVALID_AMOUNT");
  }
  const before = await tx.payRate.findUnique({ where: { effectiveFrom: toDbDate(originalFrom) } });
  if (!before) throw new BusinessError("NOT_FOUND");
  await assertRateEditable(tx, before.effectiveFrom);
  if (await isMonthClosed(tx, data.effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");
  if (data.effectiveFrom !== originalFrom) {
    const taken = await tx.payRate.findUnique({
      where: { effectiveFrom: toDbDate(data.effectiveFrom) },
    });
    if (taken) throw new BusinessError("PAY_RATE_DATE_TAKEN");
  }
  await tx.payRate.update({
    where: { id: before.id },
    data: { ...data, effectiveFrom: toDbDate(data.effectiveFrom) },
  });
  await writeAudit(tx, {
    tableName: "pay_rates",
    recordId: before.id,
    action: "update",
    oldValues: {
      effectiveFrom: originalFrom,
      permanentRate: before.permanentRate.toString(),
      internRate: before.internRate.toString(),
      incentive: before.incentive.toString(),
      incentiveThreshold: before.incentiveThreshold.toString(),
    },
    newValues: data,
    userId: user.userId,
  });
}

export async function deletePayRate(tx: Tx, user: UserContext, effectiveFrom: DateKey) {
  assertSuperAdmin(user);
  const before = await tx.payRate.findUnique({ where: { effectiveFrom: toDbDate(effectiveFrom) } });
  if (!before) throw new BusinessError("NOT_FOUND");
  await assertRateEditable(tx, before.effectiveFrom);
  await tx.payRate.delete({ where: { id: before.id } });
  await writeAudit(tx, {
    tableName: "pay_rates",
    recordId: before.id,
    action: "delete",
    oldValues: {
      effectiveFrom,
      permanentRate: before.permanentRate.toString(),
      internRate: before.internRate.toString(),
      incentive: before.incentive.toString(),
      incentiveThreshold: before.incentiveThreshold.toString(),
    },
    userId: user.userId,
  });
}

export type PayDay = {
  date: DateKey;
  // Jam "HH:MM" WIB; checkOut null bila belum absen pulang (dihitung 0 jam).
  checkIn: string;
  checkOut: string | null;
  hours: number;
  // Diisi Super Admin, bukan lewat tombol absen.
  manual: boolean;
  wage: string;
  incentive: string;
};

export type PayrollRow = {
  employeeId: number;
  name: string;
  outlet: string;
  type: EmployeeType;
  status: "active" | "inactive";
  daysWorked: number;
  hours: number;
  // Absen yang belum ditutup (lupa absen pulang).
  openDays: number;
  wage: string;
  incentiveDays: number;
  incentive: string;
  total: string;
  days: PayDay[];
};

// Rekap gaji per karyawan untuk rentang tanggal. Gaji dibebankan ke outlet tempat karyawan terdaftar.
export async function computePayroll(
  tx: Tx,
  user: UserContext,
  range: { from: DateKey; to: DateKey; warehouseId?: number; employeeId?: number },
): Promise<PayrollRow[]> {
  assertSuperAdmin(user);
  const from = toDbDate(range.from);
  const to = toDbDate(range.to);
  const employees = await tx.employee.findMany({
    where: {
      ...(range.warehouseId ? { warehouseId: range.warehouseId } : {}),
      ...(range.employeeId ? { id: range.employeeId } : {}),
      // Karyawan nonaktif tetap muncul bila masih punya absensi di rentang ini.
      OR: [{ status: "active" }, { attendances: { some: { date: { gte: from, lte: to } } } }],
    },
    orderBy: [{ warehouseId: "asc" }, { name: "asc" }],
    include: {
      warehouse: { select: { name: true } },
      attendances: { where: { date: { gte: from, lte: to } }, orderBy: { date: "asc" } },
    },
  });
  const rates = (await tx.payRate.findMany({ orderBy: { effectiveFrom: "desc" } })).map(
    (rate): PayRateRow => ({ ...rate, effectiveFrom: fromDbDate(rate.effectiveFrom) }),
  );
  const rateOn = (date: DateKey) => rates.find((rate) => rate.effectiveFrom <= date) ?? null;
  const revenues = await tx.dailyRevenue.groupBy({
    by: ["warehouseId", "date"],
    where: { date: { gte: from, lte: to } },
    _sum: { amount: true },
  });
  const revenueOf = (warehouseId: number, date: DateKey) =>
    revenues.find((row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date)?._sum
      .amount ?? new Prisma.Decimal(0);

  return employees.map((employee) => {
    let wage = new Prisma.Decimal(0);
    let incentive = new Prisma.Decimal(0);
    let incentiveDays = 0;
    let hours = 0;
    const days = employee.attendances.map((row): PayDay => {
      const date = fromDbDate(row.date);
      const dayHours = workedHours(row.checkInAt, row.checkOutAt);
      const pay = dailyPay({
        hours: dayHours,
        type: employee.type,
        rate: rateOn(date),
        outletRevenue: revenueOf(employee.warehouseId, date),
      });
      hours += dayHours;
      wage = wage.add(pay.wage);
      incentive = incentive.add(pay.incentive);
      if (pay.incentive.greaterThan(0)) incentiveDays++;
      return {
        date,
        checkIn: clockKey(row.checkInAt),
        checkOut: row.checkOutAt ? clockKey(row.checkOutAt) : null,
        hours: dayHours,
        manual: row.checkInLatitude === null,
        wage: pay.wage.toFixed(0),
        incentive: pay.incentive.toFixed(0),
      };
    });
    return {
      employeeId: employee.id,
      name: employee.name,
      outlet: employee.warehouse.name,
      type: employee.type,
      status: employee.status,
      daysWorked: days.length,
      hours,
      openDays: days.filter((day) => day.checkOut === null).length,
      wage: wage.toFixed(0),
      incentiveDays,
      incentive: incentive.toFixed(0),
      total: wage.add(incentive).toFixed(0),
      days,
    };
  });
}

export type IncentiveDay = {
  date: DateKey;
  outlet: string;
  // Jumlah karyawan tetap yang mendapat insentif hari itu.
  people: number;
  revenue: string;
  amount: string;
};

// Insentif otomatis per outlet per hari (spesifikasi 3.13). Tidak disimpan sebagai biaya; dihitung
// dari absensi dan pemasukan sehingga selalu sesuai koreksi terbaru. Urut tanggal terbaru di atas.
export async function listIncentiveDays(
  tx: Tx,
  user: UserContext,
  range: { from: DateKey; to: DateKey; warehouseId?: number },
): Promise<IncentiveDay[]> {
  const payroll = await computePayroll(tx, user, range);
  const revenues = await tx.dailyRevenue.groupBy({
    by: ["warehouseId", "date"],
    where: {
      date: { gte: toDbDate(range.from), lte: toDbDate(range.to) },
      ...(range.warehouseId ? { warehouseId: range.warehouseId } : {}),
    },
    _sum: { amount: true },
  });
  const outlets = await tx.warehouse.findMany({
    where: { type: "outlet" },
    select: { id: true, name: true },
  });
  const revenueOf = (outlet: string, date: DateKey) => {
    const warehouseId = outlets.find((row) => row.name === outlet)?.id;
    return (
      revenues.find((row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date)?._sum
        .amount ?? new Prisma.Decimal(0)
    );
  };

  const days = new Map<string, IncentiveDay>();
  for (const row of payroll) {
    for (const day of row.days) {
      if (Number(day.incentive) === 0) continue;
      const key = `${row.outlet}:${day.date}`;
      const entry = days.get(key) ?? {
        date: day.date,
        outlet: row.outlet,
        people: 0,
        revenue: revenueOf(row.outlet, day.date).toFixed(0),
        amount: "0",
      };
      entry.people += 1;
      entry.amount = new Prisma.Decimal(entry.amount).add(day.incentive).toFixed(0);
      days.set(key, entry);
    }
  }
  return [...days.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.outlet.localeCompare(b.outlet),
  );
}
