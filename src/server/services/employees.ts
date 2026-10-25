import "server-only";

import type { EmployeeType } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { generateTemporaryPassword, hashPassword } from "@/server/auth/password";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { toDbDate, type DateKey } from "@/server/time";

type EmployeeFields = {
  name: string;
  warehouseId: number;
  position: string | null;
  type: EmployeeType;
  startDate: DateKey | null;
};

// Karyawan hanya bekerja di outlet (Tostii, Lakuu), tidak di Pusat.
async function assertOutlet(tx: Tx, warehouseId: number) {
  const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
  if (!warehouse) throw new BusinessError("NOT_FOUND");
  if (warehouse.type !== "outlet") throw new BusinessError("EMPLOYEE_NOT_OUTLET");
}

// Akun admin outlet baru dengan kata sandi sementara: ditampilkan sekali ke Super Admin dan wajib
// diganti saat login pertama (spesifikasi 3.19).
async function createOutletAccount(tx: Tx, name: string, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new BusinessError("EMAIL_TAKEN", `Email ${email} sudah dipakai akun lain.`);
  }
  const temporaryPassword = generateTemporaryPassword();
  const account = await tx.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(temporaryPassword),
      role: "outlet_admin",
      mustChangePassword: true,
    },
  });
  return { account, email, temporaryPassword };
}

// Karyawan baru. Akun dibuat sekaligus bila email diisi (spesifikasi 5.3, Tambah karyawan).
export async function createEmployee(
  tx: Tx,
  user: UserContext,
  input: EmployeeFields & { email: string | null },
) {
  assertSuperAdmin(user);
  await assertOutlet(tx, input.warehouseId);
  const issued = input.email ? await createOutletAccount(tx, input.name, input.email) : null;
  const employee = await tx.employee.create({
    data: {
      name: input.name,
      warehouseId: input.warehouseId,
      position: input.position,
      type: input.type,
      startDate: input.startDate ? toDbDate(input.startDate) : null,
      userId: issued?.account.id ?? null,
    },
  });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employee.id,
    action: "create",
    newValues: { ...input, email: issued?.email ?? null, userId: issued?.account.id ?? null },
    userId: user.userId,
  });
  return {
    employee,
    issued: issued ? { email: issued.email, temporaryPassword: issued.temporaryPassword } : null,
  };
}

// Buat akun untuk karyawan aktif yang belum punya akun.
export async function createEmployeeAccount(
  tx: Tx,
  user: UserContext,
  employeeId: number,
  email: string,
) {
  assertSuperAdmin(user);
  const employee = await tx.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new BusinessError("NOT_FOUND");
  if (employee.userId !== null) throw new BusinessError("EMPLOYEE_HAS_ACCOUNT");
  if (employee.status !== "active") throw new BusinessError("EMPLOYEE_INACTIVE");
  const issued = await createOutletAccount(tx, employee.name, email);
  await tx.employee.update({ where: { id: employeeId }, data: { userId: issued.account.id } });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "update",
    oldValues: { userId: null },
    newValues: { userId: issued.account.id, email: issued.email },
    userId: user.userId,
  });
  return { email: issued.email, temporaryPassword: issued.temporaryPassword };
}

export async function updateEmployee(
  tx: Tx,
  user: UserContext,
  employeeId: number,
  input: EmployeeFields,
) {
  assertSuperAdmin(user);
  const before = await tx.employee.findUnique({ where: { id: employeeId } });
  if (!before) throw new BusinessError("NOT_FOUND");
  await assertOutlet(tx, input.warehouseId);
  const after = await tx.employee.update({
    where: { id: employeeId },
    data: { ...input, startDate: input.startDate ? toDbDate(input.startDate) : null },
  });
  // Nama akun karyawan mengikuti nama karyawan.
  if (before.userId !== null) {
    await tx.user.update({ where: { id: before.userId }, data: { name: input.name } });
  }
  const fields = (row: typeof before) => ({
    name: row.name,
    warehouseId: row.warehouseId,
    position: row.position,
    type: row.type,
    startDate: row.startDate,
  });
  const oldValues = fields(before);
  const newValues = fields(after);
  if (JSON.stringify(oldValues) === JSON.stringify(newValues)) return;
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "update",
    oldValues,
    newValues,
    userId: user.userId,
  });
}

// Menonaktifkan karyawan ikut menonaktifkan akunnya dan langsung mengakhiri semua sesi login.
// Mengaktifkan kembali tidak menyalakan akunnya: akun tetap nonaktif sampai kata sandinya direset
// (spesifikasi 3.17).
export async function setEmployeeActive(
  tx: Tx,
  user: UserContext,
  employeeId: number,
  active: boolean,
) {
  assertSuperAdmin(user);
  const employee = await tx.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new BusinessError("NOT_FOUND");
  const status = active ? "active" : "inactive";
  if (employee.status === status) return;
  await tx.employee.update({ where: { id: employeeId }, data: { status } });
  if (!active && employee.userId !== null) {
    await tx.user.update({ where: { id: employee.userId }, data: { isActive: false } });
    await tx.session.deleteMany({ where: { userId: employee.userId } });
  }
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "update",
    oldValues: { status: employee.status },
    newValues: { status },
    userId: user.userId,
  });
}

// Reset oleh Super Admin: kata sandi sementara, wajib diganti, sesi lama diakhiri. Hanya untuk akun
// karyawan; Super Admin mengganti kata sandinya sendiri lewat halaman Ganti kata sandi.
export async function resetPassword(tx: Tx, user: UserContext, targetUserId: number) {
  assertSuperAdmin(user);
  const target = await tx.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true, role: true, employee: { select: { status: true } } },
  });
  if (!target) throw new BusinessError("NOT_FOUND");
  if (target.role === "super_admin") throw new BusinessError("SUPER_ADMIN_RESET");
  // Akun karyawan nonaktif hanya bisa direset setelah karyawannya diaktifkan lagi; reset itulah
  // yang menyalakan kembali akunnya.
  if (target.role === "outlet_admin" && target.employee?.status !== "active") {
    throw new BusinessError("EMPLOYEE_INACTIVE");
  }
  const temporaryPassword = generateTemporaryPassword();
  await tx.user.update({
    where: { id: targetUserId },
    data: {
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      isActive: true,
    },
  });
  await tx.session.deleteMany({ where: { userId: targetUserId } });
  await writeAudit(tx, {
    tableName: "users",
    recordId: targetUserId,
    action: "update",
    newValues: { passwordReset: true },
    userId: user.userId,
  });
  return { email: target.email, temporaryPassword };
}

// Hapus karyawan (spesifikasi KF-31): permanen bila akunnya belum pernah dipakai mencatat apa pun
// (termasuk login); selain itu dinonaktifkan supaya riwayatnya tetap utuh.
export async function deleteEmployee(tx: Tx, user: UserContext, employeeId: number) {
  assertSuperAdmin(user);
  const employee = await tx.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new BusinessError("NOT_FOUND");
  const userId = employee.userId;
  // Riwayat (spesifikasi 3.17): absensi, atau akunnya pernah menulis data apa pun.
  const history = [
    await tx.attendance.count({ where: { employeeId } }),
    ...(userId === null
      ? []
      : [
          await tx.attendance.count({ where: { createdById: userId } }),
          await tx.stockCount.count({ where: { createdById: userId } }),
          await tx.countSession.count({ where: { completedById: userId } }),
          await tx.dailyRevenue.count({ where: { createdById: userId } }),
          await tx.auditLog.count({ where: { changedById: userId } }),
        ]),
  ].reduce((sum, count) => sum + count, 0);

  if (history > 0) {
    if (employee.status === "active") await setEmployeeActive(tx, user, employeeId, false);
    return "deactivated" as const;
  }
  await tx.employee.delete({ where: { id: employeeId } });
  if (userId !== null) {
    await tx.session.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId } });
  }
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "delete",
    oldValues: { name: employee.name, warehouseId: employee.warehouseId, userId },
    userId: user.userId,
  });
  return "deleted" as const;
}
