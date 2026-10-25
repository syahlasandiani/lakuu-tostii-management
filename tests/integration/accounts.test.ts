import { describe, expect, it } from "vitest";

import {
  assertLoginAllowed,
  authenticate,
  changeOwnPassword,
  LOGIN_MAX_FAILURES,
  recordLoginAttempt,
} from "@/server/services/accounts";
import {
  createEmployee,
  createEmployeeAccount,
  resetPassword,
  setEmployeeActive,
} from "@/server/services/employees";
import { contextFor, inRollback, SUPER_EMAIL } from "../support/db";

describe("akun dan karyawan", () => {
  it("login berhasil dengan kata sandi benar dan gagal dengan yang salah", async () => {
    await inRollback(async (tx) => {
      expect((await authenticate(tx, "FASYA@example.com", "password123")).role).toBe("super_admin");
      await expect(authenticate(tx, SUPER_EMAIL, "salah")).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
      await expect(authenticate(tx, "tidak.ada@example.com", "x")).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
    });
  });

  it("karyawan baru dibuat bersama akun yang wajib ganti kata sandi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } });
      const { employee, issued } = await createEmployee(tx, user, {
        name: "Salma",
        warehouseId: tostii.id,
        position: "Barista",
        type: "permanent",
        startDate: "2026-10-01",
        email: "Salma@Example.com",
      });
      // Kata sandi sementara dibuat sistem: 12 karakter, tanpa huruf yang mirip.
      expect(issued!.temporaryPassword).toMatch(/^[a-km-np-zA-HJ-NP-Z2-9]{12}$/);
      expect(issued!.email).toBe("salma@example.com");
      const account = await tx.user.findUniqueOrThrow({ where: { id: employee.userId! } });
      expect(account).toMatchObject({
        role: "outlet_admin",
        mustChangePassword: true,
        isActive: true,
      });
      await changeOwnPassword(tx, account.id, {
        currentPassword: issued!.temporaryPassword,
        newPassword: "kataSandiBaru",
      });
      expect(
        (await tx.user.findUniqueOrThrow({ where: { id: account.id } })).mustChangePassword,
      ).toBe(false);
    });
  });

  it("karyawan boleh tanpa akun; akun dibuat belakangan lewat Buat akun", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } });
      const { employee, issued } = await createEmployee(tx, user, {
        name: "Rani",
        warehouseId: tostii.id,
        position: null,
        type: "intern",
        startDate: null,
        email: null,
      });
      expect(issued).toBeNull();
      expect(employee).toMatchObject({ userId: null, position: null, startDate: null });
      const account = await createEmployeeAccount(tx, user, employee.id, "rani@example.com");
      expect(account.temporaryPassword).toHaveLength(12);
      await expect(
        createEmployeeAccount(tx, user, employee.id, "rani2@example.com"),
      ).rejects.toMatchObject({ code: "EMPLOYEE_HAS_ACCOUNT" });
      await expect(
        createEmployee(tx, user, {
          name: "Rani Kembar",
          warehouseId: tostii.id,
          position: null,
          type: "intern",
          startDate: null,
          email: "rani@example.com",
        }),
      ).rejects.toMatchObject({ message: "Email rani@example.com sudah dipakai akun lain." });
    });
  });

  it("karyawan tidak bisa ditempatkan di Pusat, baik lewat layanan maupun langsung ke database", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      await expect(
        createEmployee(tx, user, {
          name: "Dimas",
          warehouseId: pusat.id,
          position: "Gudang",
          type: "permanent",
          startDate: "2026-10-01",
          email: "dimas@example.com",
        }),
      ).rejects.toMatchObject({ code: "EMPLOYEE_NOT_OUTLET" });
      const employee = await tx.employee.findFirstOrThrow();
      await expect(
        tx.employee.update({ where: { id: employee.id }, data: { warehouseId: pusat.id } }),
      ).rejects.toThrow(/hanya boleh menunjuk gudang outlet/);
    });
  });

  it("menonaktifkan karyawan langsung mengakhiri sesinya dan menolak login", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const employee = await tx.employee.findFirstOrThrow({
        where: { userId: { not: null } },
        include: { user: true },
      });
      const userId = employee.userId!;
      await tx.session.create({
        data: {
          userId,
          tokenHash: "contoh-hash",
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });

      await setEmployeeActive(tx, user, employee.id, false);

      expect(await tx.session.count({ where: { userId } })).toBe(0);
      await expect(authenticate(tx, employee.user!.email, "password123")).rejects.toMatchObject({
        code: "ACCOUNT_INACTIVE",
      });
      // Diaktifkan lagi: akunnya tetap nonaktif sampai kata sandinya direset (spesifikasi 3.17).
      await setEmployeeActive(tx, user, employee.id, true);
      expect((await tx.user.findUniqueOrThrow({ where: { id: userId } })).isActive).toBe(false);
      await resetPassword(tx, user, userId);
      expect((await tx.user.findUniqueOrThrow({ where: { id: userId } })).isActive).toBe(true);
    });
  });

  it("reset kata sandi oleh Super Admin mewajibkan ganti kata sandi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const employee = await tx.employee.findFirstOrThrow({ where: { userId: { not: null } } });
      const issued = await resetPassword(tx, user, employee.userId!);
      const account = await tx.user.findUniqueOrThrow({ where: { id: employee.userId! } });
      expect(account.mustChangePassword).toBe(true);
      expect(issued.email).toBe(account.email);
      expect((await authenticate(tx, account.email, issued.temporaryPassword)).id).toBe(account.id);
      // Kata sandi sementara tidak pernah masuk log perubahan.
      const logs = await tx.auditLog.findMany({
        where: { tableName: "users", recordId: String(account.id) },
      });
      expect(JSON.stringify(logs)).not.toContain(issued.temporaryPassword);
    });
  });

  it("Super Admin tidak bisa mereset kata sandi Super Admin, termasuk akunnya sendiri", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const admins = await tx.user.findMany({ where: { role: "super_admin" } });
      expect(admins.length).toBeGreaterThan(1);
      for (const admin of admins) {
        await expect(resetPassword(tx, user, admin.id)).rejects.toMatchObject({
          code: "SUPER_ADMIN_RESET",
        });
      }
    });
  });

  it("login ditolak setelah 5 kali gagal dalam 15 menit per email dan IP", async () => {
    await inRollback(async (tx) => {
      const attempt = { email: "Uji.Batas@example.com", ip: "10.0.0.9" };
      for (let index = 0; index < LOGIN_MAX_FAILURES - 1; index++) {
        await recordLoginAttempt(tx, { ...attempt, succeeded: false });
      }
      await assertLoginAllowed(tx, attempt.email, attempt.ip);
      // Login berhasil di sela-sela tidak menghapus hitungan gagal.
      await recordLoginAttempt(tx, { ...attempt, succeeded: true });
      await recordLoginAttempt(tx, { ...attempt, succeeded: false });
      await expect(assertLoginAllowed(tx, attempt.email, attempt.ip)).rejects.toMatchObject({
        code: "TOO_MANY_ATTEMPTS",
      });
      // IP lain dan 15 menit kemudian tidak terkena batas.
      await assertLoginAllowed(tx, attempt.email, "10.0.0.10");
      await assertLoginAllowed(tx, attempt.email, attempt.ip, new Date(Date.now() + 16 * 60_000));
    });
  });
});
