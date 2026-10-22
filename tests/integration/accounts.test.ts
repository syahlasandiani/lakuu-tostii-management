import { describe, expect, it } from "vitest";

import {
  assertLoginAllowed,
  authenticate,
  changeOwnPassword,
  LOGIN_MAX_FAILURES,
  recordLoginAttempt,
} from "@/server/services/accounts";
import {
  createEmployeeWithAccount,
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
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii Soedarto" } });
      const employee = await createEmployeeWithAccount(tx, user, {
        name: "Salma",
        warehouseId: tostii.id,
        position: "Barista",
        type: "permanent",
        startDate: "2026-10-01",
        email: "salma@example.com",
      });
      // Kata sandi sementara dibuat sistem: 12 karakter, tanpa huruf yang mirip.
      expect(employee.temporaryPassword).toMatch(/^[a-km-np-zA-HJ-NP-Z2-9]{12}$/);
      const account = await tx.user.findUniqueOrThrow({ where: { id: employee.userId } });
      expect(account).toMatchObject({
        role: "outlet_admin",
        mustChangePassword: true,
        isActive: true,
      });
      await changeOwnPassword(tx, account.id, {
        currentPassword: employee.temporaryPassword,
        newPassword: "kataSandiBaru",
      });
      expect(
        (await tx.user.findUniqueOrThrow({ where: { id: account.id } })).mustChangePassword,
      ).toBe(false);
    });
  });

  it("karyawan tidak bisa ditempatkan di Pusat, baik lewat layanan maupun langsung ke database", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      await expect(
        createEmployeeWithAccount(tx, user, {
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
      const employee = await tx.employee.findFirstOrThrow({ include: { user: true } });
      await tx.session.create({
        data: {
          userId: employee.userId,
          tokenHash: "contoh-hash",
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });

      await setEmployeeActive(tx, user, employee.id, false);

      expect(await tx.session.count({ where: { userId: employee.userId } })).toBe(0);
      await expect(authenticate(tx, employee.user.email, "password123")).rejects.toMatchObject({
        code: "ACCOUNT_INACTIVE",
      });
    });
  });

  it("reset kata sandi oleh Super Admin mewajibkan ganti kata sandi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const employee = await tx.employee.findFirstOrThrow();
      const issued = await resetPassword(tx, user, employee.userId);
      const account = await tx.user.findUniqueOrThrow({ where: { id: employee.userId } });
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
