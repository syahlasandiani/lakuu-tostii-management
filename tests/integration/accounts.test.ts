import { describe, expect, it } from "vitest";

import {
  assertLoginAllowed,
  authenticate,
  changeOwnPassword,
  createOutletAccount,
  deactivateOutletAccount,
  deleteOutletAccount,
  LOGIN_MAX_FAILURES,
  recordLoginAttempt,
  resetPassword,
  updateOutletAccount,
} from "@/server/services/accounts";
import { contextFor, inRollback, SUPER_EMAIL } from "../support/db";

describe("akun", () => {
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

  it("akun admin outlet baru wajib ganti kata sandi saat login pertama", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } });
      const issued = await createOutletAccount(tx, user, {
        name: "Salma",
        warehouseId: tostii.id,
        email: "Salma@Example.com",
      });
      // Kata sandi sementara dibuat sistem: 12 karakter, tanpa huruf yang mirip.
      expect(issued.temporaryPassword).toMatch(/^[a-km-np-zA-HJ-NP-Z2-9]{12}$/);
      expect(issued.email).toBe("salma@example.com");
      const account = await tx.user.findUniqueOrThrow({ where: { email: issued.email } });
      expect(account).toMatchObject({
        role: "outlet_admin",
        warehouseId: tostii.id,
        mustChangePassword: true,
        isActive: true,
      });
      await changeOwnPassword(tx, account.id, {
        currentPassword: issued.temporaryPassword,
        newPassword: "kataSandiBaru",
      });
      expect(
        (await tx.user.findUniqueOrThrow({ where: { id: account.id } })).mustChangePassword,
      ).toBe(false);
      await expect(
        createOutletAccount(tx, user, {
          name: "Salma Kembar",
          warehouseId: tostii.id,
          email: "salma@example.com",
        }),
      ).rejects.toMatchObject({ message: "Email salma@example.com sudah dipakai akun lain." });
    });
  });

  it("admin outlet tidak bisa ditempatkan di Pusat, baik lewat layanan maupun langsung ke database", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
      await expect(
        createOutletAccount(tx, user, {
          name: "Dimas",
          warehouseId: pusat.id,
          email: "dimas@example.com",
        }),
      ).rejects.toMatchObject({ code: "ACCOUNT_NOT_OUTLET" });
      const admin = await tx.user.findFirstOrThrow({ where: { role: "outlet_admin" } });
      await expect(
        updateOutletAccount(tx, user, admin.id, { name: admin.name, warehouseId: pusat.id }),
      ).rejects.toMatchObject({ code: "ACCOUNT_NOT_OUTLET" });
      await expect(
        tx.user.update({ where: { id: admin.id }, data: { warehouseId: pusat.id } }),
      ).rejects.toThrow(/hanya boleh menunjuk gudang outlet/);
    });
  });

  it("admin outlet wajib punya outlet, Super Admin tidak boleh punya", async () => {
    await inRollback(async (tx) => {
      const admin = await tx.user.findFirstOrThrow({ where: { role: "outlet_admin" } });
      await expect(
        tx.user.update({ where: { id: admin.id }, data: { warehouseId: null } }),
      ).rejects.toThrow(/users_outlet_matches_role/);
    });
  });

  it("menonaktifkan akun langsung mengakhiri sesinya; reset kata sandi mengaktifkannya lagi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const account = await tx.user.findFirstOrThrow({
        where: { role: "outlet_admin", isActive: true },
      });
      await tx.session.create({
        data: {
          userId: account.id,
          tokenHash: "contoh-hash",
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });

      await deactivateOutletAccount(tx, user, account.id);

      expect(await tx.session.count({ where: { userId: account.id } })).toBe(0);
      await expect(authenticate(tx, account.email, "password123")).rejects.toMatchObject({
        code: "ACCOUNT_INACTIVE",
      });
      const issued = await resetPassword(tx, user, account.id);
      expect((await tx.user.findUniqueOrThrow({ where: { id: account.id } })).isActive).toBe(true);
      expect((await authenticate(tx, account.email, issued.temporaryPassword)).id).toBe(account.id);
    });
  });

  it("hapus akun: permanen bila belum punya riwayat, dinonaktifkan bila sudah", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } });
      const issued = await createOutletAccount(tx, user, {
        name: "Baru",
        warehouseId: tostii.id,
        email: "baru@example.com",
      });
      const fresh = await tx.user.findUniqueOrThrow({ where: { email: issued.email } });
      expect(await deleteOutletAccount(tx, user, fresh.id)).toBe("deleted");
      expect(await tx.user.findUnique({ where: { id: fresh.id } })).toBeNull();

      // Akun yang pernah mengirim rekap stok punya riwayat, jadi hanya dinonaktifkan.
      const used = await tx.user.findFirstOrThrow({ where: { role: "outlet_admin" } });
      await tx.auditLog.create({
        data: {
          tableName: "count_sessions",
          recordId: "uji",
          action: "create",
          changedById: used.id,
        },
      });
      expect(await deleteOutletAccount(tx, user, used.id)).toBe("deactivated");
      expect((await tx.user.findUniqueOrThrow({ where: { id: used.id } })).isActive).toBe(false);
    });
  });

  it("reset kata sandi oleh Super Admin mewajibkan ganti kata sandi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const admin = await tx.user.findFirstOrThrow({ where: { role: "outlet_admin" } });
      const issued = await resetPassword(tx, user, admin.id);
      const account = await tx.user.findUniqueOrThrow({ where: { id: admin.id } });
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
          code: "SUPER_ADMIN_ACCOUNT",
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
