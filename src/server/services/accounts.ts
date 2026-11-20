import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import {
  generateTemporaryPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
  verifyPassword,
} from "@/server/auth/password";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";

// Hash tiruan supaya waktu jawab sama saat email tidak terdaftar (tidak membocorkan email mana yang ada).
let dummyHash: Promise<string> | null = null;

export async function authenticate(tx: Tx, email: string, password: string) {
  const user = await tx.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, passwordHash: true, isActive: true, role: true, mustChangePassword: true },
  });
  if (!user) {
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(await dummyHash, password);
    throw new BusinessError("INVALID_CREDENTIALS");
  }
  if (!(await verifyPassword(user.passwordHash, password)))
    throw new BusinessError("INVALID_CREDENTIALS");
  if (!user.isActive) throw new BusinessError("ACCOUNT_INACTIVE");
  return user;
}

// Batas percobaan masuk: 5 kali gagal per email dan IP dalam 15 menit terakhir.
export const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function assertLoginAllowed(tx: Tx, email: string, ip: string, now = new Date()) {
  const failures = await tx.loginAttempt.findMany({
    where: {
      email: email.trim().toLowerCase(),
      ip,
      succeeded: false,
      createdAt: { gte: new Date(now.getTime() - LOGIN_WINDOW_MS) },
    },
    orderBy: { createdAt: "desc" },
    take: LOGIN_MAX_FAILURES,
    select: { createdAt: true },
  });
  if (failures.length >= LOGIN_MAX_FAILURES) {
    // Terkunci 15 menit sejak percobaan gagal kelima.
    const until = failures[0].createdAt.getTime() + LOGIN_WINDOW_MS;
    const minutes = Math.max(1, Math.ceil((until - now.getTime()) / 60_000));
    throw new BusinessError(
      "TOO_MANY_ATTEMPTS",
      `Terlalu banyak percobaan masuk. Coba lagi dalam ${minutes} menit.`,
    );
  }
}

// Dicatat di luar transaksi login, supaya percobaan gagal tetap tersimpan.
export async function recordLoginAttempt(
  tx: Tx,
  input: { email: string; ip: string; succeeded: boolean },
) {
  await tx.loginAttempt.create({
    data: { email: input.email.trim().toLowerCase(), ip: input.ip, succeeded: input.succeeded },
  });
}

export async function changeOwnPassword(
  tx: Tx,
  userId: number,
  input: { currentPassword: string; newPassword: string },
  // Sesi yang sedang dipakai tetap berlaku; sesi lain diputus (spesifikasi 3.19).
  keepSessionId?: number,
) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) throw new BusinessError("NOT_FOUND");
  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    throw new BusinessError("INVALID_CREDENTIALS", "Kata sandi lama salah.");
  }
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new BusinessError("INVALID_INPUT", `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  if (input.newPassword === input.currentPassword) {
    throw new BusinessError("INVALID_INPUT", "Kata sandi baru harus berbeda dari yang lama.");
  }
  await tx.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(input.newPassword), mustChangePassword: false },
  });
  await tx.session.deleteMany({
    where: { userId, ...(keepSessionId ? { NOT: { id: keepSessionId } } : {}) },
  });
  await writeAudit(tx, {
    tableName: "users",
    recordId: userId,
    action: "update",
    newValues: { passwordChanged: true },
    userId,
  });
}

// ───────────── Akun admin outlet (dikelola Super Admin) ─────────────

type OutletAccountFields = { name: string; warehouseId: number };

// Admin outlet hanya bertugas di outlet (Tostii, Lakuu Kopi), tidak di Gudang Pusat.
async function assertOutlet(tx: Tx, warehouseId: number) {
  const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
  if (!warehouse) throw new BusinessError("NOT_FOUND");
  if (warehouse.type !== "outlet") throw new BusinessError("ACCOUNT_NOT_OUTLET");
}

async function findOutletAccount(tx: Tx, userId: number) {
  const account = await tx.user.findUnique({ where: { id: userId } });
  if (!account) throw new BusinessError("NOT_FOUND");
  if (account.role === "super_admin") throw new BusinessError("SUPER_ADMIN_ACCOUNT");
  return account;
}

// Akun baru dengan kata sandi sementara: ditampilkan sekali ke Super Admin dan wajib diganti saat
// login pertama.
export async function createOutletAccount(
  tx: Tx,
  user: UserContext,
  input: OutletAccountFields & { email: string },
) {
  assertSuperAdmin(user);
  await assertOutlet(tx, input.warehouseId);
  const email = input.email.trim().toLowerCase();
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new BusinessError("EMAIL_TAKEN", `Email ${email} sudah dipakai akun lain.`);
  }
  const temporaryPassword = generateTemporaryPassword();
  const account = await tx.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: await hashPassword(temporaryPassword),
      role: "outlet_admin",
      warehouseId: input.warehouseId,
      mustChangePassword: true,
    },
  });
  await writeAudit(tx, {
    tableName: "users",
    recordId: account.id,
    action: "create",
    newValues: { name: input.name, email, warehouseId: input.warehouseId },
    userId: user.userId,
  });
  return { email, temporaryPassword };
}

export async function updateOutletAccount(
  tx: Tx,
  user: UserContext,
  userId: number,
  input: OutletAccountFields,
) {
  assertSuperAdmin(user);
  const before = await findOutletAccount(tx, userId);
  await assertOutlet(tx, input.warehouseId);
  if (before.name === input.name && before.warehouseId === input.warehouseId) return;
  await tx.user.update({ where: { id: userId }, data: input });
  await writeAudit(tx, {
    tableName: "users",
    recordId: userId,
    action: "update",
    oldValues: { name: before.name, warehouseId: before.warehouseId },
    newValues: input,
    userId: user.userId,
  });
}

// Menonaktifkan akun langsung mengakhiri semua sesi login. Akun aktif kembali lewat reset kata
// sandi, supaya pemiliknya mendapat kata sandi baru.
export async function deactivateOutletAccount(tx: Tx, user: UserContext, userId: number) {
  assertSuperAdmin(user);
  const account = await findOutletAccount(tx, userId);
  if (!account.isActive) return;
  await tx.user.update({ where: { id: userId }, data: { isActive: false } });
  await tx.session.deleteMany({ where: { userId } });
  await writeAudit(tx, {
    tableName: "users",
    recordId: userId,
    action: "update",
    oldValues: { isActive: true },
    newValues: { isActive: false },
    userId: user.userId,
  });
}

// Reset oleh Super Admin: kata sandi sementara, wajib diganti, sesi lama diakhiri, dan akun yang
// nonaktif menjadi aktif lagi. Super Admin mengganti kata sandinya sendiri lewat Ganti kata sandi.
export async function resetPassword(tx: Tx, user: UserContext, userId: number) {
  assertSuperAdmin(user);
  const account = await findOutletAccount(tx, userId);
  const temporaryPassword = generateTemporaryPassword();
  await tx.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      isActive: true,
    },
  });
  await tx.session.deleteMany({ where: { userId } });
  await writeAudit(tx, {
    tableName: "users",
    recordId: userId,
    action: "update",
    newValues: { passwordReset: true, ...(account.isActive ? {} : { isActive: true }) },
    userId: user.userId,
  });
  return { email: account.email, temporaryPassword };
}

// Hapus akun: permanen bila akunnya belum pernah dipakai mencatat apa pun; selain itu dinonaktifkan
// supaya riwayatnya tetap utuh.
export async function deleteOutletAccount(tx: Tx, user: UserContext, userId: number) {
  assertSuperAdmin(user);
  const account = await findOutletAccount(tx, userId);
  const history = [
    await tx.stockCount.count({ where: { createdById: userId } }),
    await tx.countSession.count({ where: { completedById: userId } }),
    await tx.shipment.count({ where: { receivedById: userId } }),
    await tx.auditLog.count({ where: { changedById: userId } }),
  ].reduce((sum, count) => sum + count, 0);
  if (history > 0) {
    await deactivateOutletAccount(tx, user, userId);
    return "deactivated" as const;
  }
  await tx.session.deleteMany({ where: { userId } });
  await tx.user.delete({ where: { id: userId } });
  await writeAudit(tx, {
    tableName: "users",
    recordId: userId,
    action: "delete",
    oldValues: { name: account.name, email: account.email, warehouseId: account.warehouseId },
    userId: user.userId,
  });
  return "deleted" as const;
}
