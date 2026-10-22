import "server-only";

import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/server/auth/password";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";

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
