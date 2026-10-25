import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getAttendanceSheet } from "@/server/dto/attendance";
import {
  clockIn,
  clockOut,
  deleteAttendance,
  distanceMeters,
  saveAttendance,
  setOutletLocation,
  workedHours,
} from "@/server/services/attendance";
import { createEmployee, deleteEmployee } from "@/server/services/employees";
import { addPayRate, computePayroll } from "@/server/services/payroll";
import { submitDailyRevenue } from "@/server/services/revenues";
import { previousDateKey, todayKey, toDbDate, zonedDateTime } from "@/server/time";
import { createTestOutlet, inRollback } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);
const at = (clock: string, date = today) => zonedDateTime(date, clock);

// Titik outlet uji dan posisi HP di sekitarnya.
const OUTLET = { latitude: -7.05, longitude: 110.44 };
const NEAR = { latitude: -7.0505, longitude: 110.4402, accuracy: 15 }; // ±60 m
const FAR = { latitude: -7.06, longitude: 110.44, accuracy: 15 }; // ±1,1 km

const FORBIDDEN =
  /price|value|nominal|amount|salary|harga|nilai|gaji|wage|rate|incentive|upah|latitude|longitude/i;

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
  }
  return [];
}

async function setup(tx: Tx) {
  const context = await createTestOutlet(tx);
  await setOutletLocation(tx, context.boss, {
    warehouseId: context.outlet.id,
    ...OUTLET,
    radius: 150,
  });
  const employee = await tx.employee.findUniqueOrThrow({ where: { userId: context.admin.userId } });
  return { ...context, employee };
}

describe("aturan absensi", () => {
  it("lama kerja dibulatkan ke bawah per 30 menit; belum pulang = 0", () => {
    expect(workedHours(at("13:00"), at("21:00"))).toBe(8);
    expect(workedHours(at("07:47"), at("17:05"))).toBe(9);
    expect(workedHours(at("07:47"), at("17:20"))).toBe(9.5);
    expect(workedHours(at("07:47"), null)).toBe(0);
  });

  it("jarak dihitung dalam meter", () => {
    expect(Math.round(distanceMeters(OUTLET, NEAR))).toBeGreaterThan(40);
    expect(Math.round(distanceMeters(OUTLET, NEAR))).toBeLessThan(80);
    expect(Math.round(distanceMeters(OUTLET, FAR) / 100)).toBe(11);
  });
});

describe("tombol absen", () => {
  it("masuk dan pulang memakai jam server, sekali per hari", async () => {
    await inRollback(async (tx) => {
      const { admin, employee } = await setup(tx);
      await expect(clockOut(tx, admin, NEAR, at("12:00"))).rejects.toMatchObject({
        code: "NOT_CLOCKED_IN",
      });
      await clockIn(tx, admin, NEAR, at("13:00"));
      await expect(clockIn(tx, admin, NEAR, at("13:05"))).rejects.toMatchObject({
        code: "ALREADY_CLOCKED_IN",
      });
      await clockOut(tx, admin, NEAR, at("21:00"));
      await expect(clockOut(tx, admin, NEAR, at("21:30"))).rejects.toMatchObject({
        code: "ATTENDANCE_LOCKED",
      });
      const row = await tx.attendance.findFirstOrThrow({ where: { employeeId: employee.id } });
      expect(row.checkInAt.toISOString()).toBe(at("13:00").toISOString());
      expect(row.checkInDistance).toBeLessThan(80);
      expect(row.checkInAccuracy).toBe(15);
    });
  });

  it("ditolak di luar area outlet, bila lokasi kurang akurat, atau lokasi outlet belum diatur", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet } = await setup(tx);
      await expect(clockIn(tx, admin, FAR)).rejects.toMatchObject({
        code: "OUTSIDE_GEOFENCE",
        message: expect.stringMatching(/sekitar 11\d\d m/),
      });
      await expect(clockIn(tx, admin, { ...NEAR, accuracy: 300 })).rejects.toMatchObject({
        code: "LOCATION_INACCURATE",
      });
      await expect(clockIn(tx, boss, NEAR)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await tx.warehouse.update({
        where: { id: outlet.id },
        data: { latitude: null, longitude: null },
      });
      await expect(clockIn(tx, admin, NEAR)).rejects.toMatchObject({
        code: "OUTLET_LOCATION_NOT_SET",
      });
    });
  });

  it("karyawan melihat jamnya sendiri tanpa angka upah atau koordinat", async () => {
    await inRollback(async (tx) => {
      const { admin } = await setup(tx);
      await clockIn(tx, admin, NEAR, at("08:00"));
      const sheet = await getAttendanceSheet(tx, admin);
      expect(sheet.current).toMatchObject({ checkIn: "08:00", checkOut: null, hours: 0 });
      expect(sheet).toMatchObject({ locationReady: true, radius: 150 });
      expect(keysOf(sheet).filter((key) => FORBIDDEN.test(key))).toEqual([]);
    });
  });

  it("database menolak jam pulang sebelum jam masuk", async () => {
    await inRollback(async (tx) => {
      const { admin, employee } = await setup(tx);
      await expect(
        tx.attendance.create({
          data: {
            employeeId: employee.id,
            date: toDbDate(today),
            checkInAt: at("20:00"),
            checkOutAt: at("10:00"),
            createdById: admin.userId,
          },
        }),
      ).rejects.toThrow(/attendances_times_valid/);
    });
  });
});

describe("koreksi absensi oleh Super Admin", () => {
  it("mengisi, menutup absen yang lupa pulang, dan menghapus dengan alasan", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, employee } = await setup(tx);
      const base = { employeeId: employee.id, date: "2026-09-10" };
      await expect(
        saveAttendance(tx, boss, { ...base, checkIn: "09:00", checkOut: "17:00", reason: "" }),
      ).rejects.toMatchObject({ code: "REASON_REQUIRED" });
      await expect(
        saveAttendance(tx, admin, { ...base, checkIn: "09:00", checkOut: null, reason: "Lupa" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(
        saveAttendance(tx, boss, { ...base, checkIn: "17:00", checkOut: "09:00", reason: "Uji" }),
      ).rejects.toMatchObject({ code: "INVALID_HOURS" });

      // Absen masuk saja (misalnya lupa pulang), lalu ditutup belakangan.
      expect(
        await saveAttendance(tx, boss, {
          ...base,
          checkIn: "09:00",
          checkOut: null,
          reason: "HP mati",
        }),
      ).toBe(true);
      let [row] = await computePayroll(tx, boss, {
        from: base.date,
        to: base.date,
        employeeId: employee.id,
      });
      expect(row).toMatchObject({ hours: 0, openDays: 1 });
      expect(
        await saveAttendance(tx, boss, {
          ...base,
          checkIn: "09:00",
          checkOut: "17:30",
          reason: "Lupa pulang",
        }),
      ).toBe(true);
      expect(
        await saveAttendance(tx, boss, {
          ...base,
          checkIn: "09:00",
          checkOut: "17:30",
          reason: "Ulang",
        }),
      ).toBe(false);
      [row] = await computePayroll(tx, boss, {
        from: base.date,
        to: base.date,
        employeeId: employee.id,
      });
      expect(row).toMatchObject({ hours: 8.5, openDays: 0, wage: "59500" });
      expect(row.days[0]).toMatchObject({ checkIn: "09:00", checkOut: "17:30", manual: true });

      await deleteAttendance(tx, boss, { ...base, reason: "Salah orang" });
      expect(await tx.attendance.count({ where: { employeeId: employee.id } })).toBe(0);
    });
  });
});

describe("gaji dan insentif", () => {
  // Contoh di spesifikasi 7.5: masuk 13, keluar 21, pemasukan Rp1.270.000.
  it("karyawan tetap 8 jam × Rp7.000 + insentif Rp10.000 saat pemasukan melewati batas", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, employee } = await setup(tx);
      await clockIn(tx, admin, NEAR, at("13:00"));
      await clockOut(tx, admin, NEAR, at("21:00"));
      await saveAttendance(tx, boss, {
        employeeId: employee.id,
        date: yesterday,
        checkIn: "08:00",
        checkOut: "12:00",
        reason: "Lupa absen",
      });
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "850000", qris: "420000", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      await submitDailyRevenue(tx, admin, {
        date: yesterday,
        amounts: { cash: "300000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      const [row] = await computePayroll(tx, boss, {
        from: yesterday,
        to: today,
        warehouseId: outlet.id,
      });
      expect(row).toMatchObject({
        type: "permanent",
        daysWorked: 2,
        hours: 12,
        wage: "84000",
        incentiveDays: 1,
        incentive: "10000",
        total: "94000",
      });
    });
  });

  it("magang memakai tarif magang tanpa insentif; tarif baru berlaku sejak tanggalnya", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, employee } = await setup(tx);
      await tx.employee.update({ where: { id: employee.id }, data: { type: "intern" } });
      await saveAttendance(tx, boss, {
        employeeId: employee.id,
        date: yesterday,
        checkIn: "10:00",
        checkOut: "14:00",
        reason: "Uji",
      });
      await clockIn(tx, admin, NEAR, at("10:00"));
      await clockOut(tx, admin, NEAR, at("14:00"));
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "2000000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      await addPayRate(tx, boss, {
        effectiveFrom: today,
        permanentRate: "8000",
        internRate: "6000",
        incentive: "15000",
        incentiveThreshold: "1000000",
      });
      await expect(
        addPayRate(tx, boss, {
          effectiveFrom: today,
          permanentRate: "1",
          internRate: "1",
          incentive: "1",
          incentiveThreshold: "1",
        }),
      ).rejects.toMatchObject({ code: "PAY_RATE_DATE_TAKEN" });
      const [row] = await computePayroll(tx, boss, {
        from: yesterday,
        to: today,
        warehouseId: outlet.id,
      });
      // Kemarin 4 × 5.000 (tarif lama), hari ini 4 × 6.000 (tarif baru), tanpa insentif.
      expect(row).toMatchObject({ wage: "44000", incentive: "0", total: "44000" });
    });
  });
});

describe("hapus karyawan", () => {
  it("permanen bila belum punya riwayat, dinonaktifkan bila sudah", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, employee } = await setup(tx);
      const { employee: fresh } = await createEmployee(tx, boss, {
        name: "Belum pernah login",
        warehouseId: outlet.id,
        position: "Kasir",
        type: "intern",
        startDate: "2026-10-01",
        email: "baru.sekali@example.com",
      });
      expect(await deleteEmployee(tx, boss, fresh.id)).toBe("deleted");
      expect(await tx.user.count({ where: { email: "baru.sekali@example.com" } })).toBe(0);

      await clockIn(tx, admin, NEAR);
      expect(await deleteEmployee(tx, boss, employee.id)).toBe("deactivated");
      expect(await tx.employee.findUniqueOrThrow({ where: { id: employee.id } })).toMatchObject({
        status: "inactive",
      });
    });
  });
});
