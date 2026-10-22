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
  position: string;
  type: EmployeeType;
  startDate: DateKey;
};

// Karyawan hanya bekerja di outlet (Tostii Soedarto, Lakuu FIB, dan outlet lain yang ditambahkan), tidak di Pusat.
async function assertOutlet(tx: Tx, warehouseId: number) {
  const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
  if (!warehouse) throw new BusinessError("NOT_FOUND");
  if (warehouse.type !== "outlet") throw new BusinessError("EMPLOYEE_NOT_OUTLET");
}

// Karyawan selalu dibuat bersama akun admin outlet-nya. Kata sandi sementara dibuat sistem,
// ditampilkan sekali ke Super Admin, dan wajib diganti saat login pertama.
export async function createEmployeeWithAccount(
  tx: Tx,
  user: UserContext,
  input: EmployeeFields & { email: string },
) {
  assertSuperAdmin(user);
  await assertOutlet(tx, input.warehouseId);
  const email = input.email.trim().toLowerCase();
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new BusinessError("EMAIL_TAKEN");
  }

  const temporaryPassword = generateTemporaryPassword();
  const account = await tx.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: await hashPassword(temporaryPassword),
      role: "outlet_admin",
      mustChangePassword: true,
    },
  });
  const employee = await tx.employee.create({
    data: {
      name: input.name,
      warehouseId: input.warehouseId,
      position: input.position,
      type: input.type,
      startDate: toDbDate(input.startDate),
      userId: account.id,
    },
  });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employee.id,
    action: "create",
    newValues: { ...input, email, userId: account.id },
    userId: user.userId,
  });
  return { ...employee, email, temporaryPassword };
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
    data: { ...input, startDate: toDbDate(input.startDate) },
  });
  await tx.user.update({ where: { id: before.userId }, data: { name: input.name } });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "update",
    oldValues: {
      name: before.name,
      warehouseId: before.warehouseId,
      position: before.position,
      type: before.type,
      startDate: before.startDate,
    },
    newValues: {
      name: after.name,
      warehouseId: after.warehouseId,
      position: after.position,
      type: after.type,
      startDate: after.startDate,
    },
    userId: user.userId,
  });
}

// Menonaktifkan karyawan ikut menonaktifkan akunnya dan langsung mengakhiri semua sesi login.
export async function setEmployeeActive(
  tx: Tx,
  user: UserContext,
  employeeId: number,
  active: boolean,
) {
  assertSuperAdmin(user);
  const employee = await tx.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw new BusinessError("NOT_FOUND");
  await tx.employee.update({
    where: { id: employeeId },
    data: { status: active ? "active" : "inactive" },
  });
  await tx.user.update({ where: { id: employee.userId }, data: { isActive: active } });
  if (!active) await tx.session.deleteMany({ where: { userId: employee.userId } });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "update",
    oldValues: { status: employee.status },
    newValues: { status: active ? "active" : "inactive" },
    userId: user.userId,
  });
}

// Reset oleh Super Admin: kata sandi sementara, wajib diganti, sesi lama diakhiri.
export async function resetPassword(tx: Tx, user: UserContext, targetUserId: number) {
  assertSuperAdmin(user);
  const target = await tx.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, email: true },
  });
  if (!target) throw new BusinessError("NOT_FOUND");
  const temporaryPassword = generateTemporaryPassword();
  await tx.user.update({
    where: { id: targetUserId },
    data: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true },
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
  const history = [
    await tx.attendance.count({ where: { OR: [{ employeeId }, { createdById: userId }] } }),
    await tx.stockCount.count({ where: { createdById: userId } }),
    await tx.countSession.count({ where: { completedById: userId } }),
    await tx.dailyRevenue.count({ where: { createdById: userId } }),
    await tx.auditLog.count({ where: { changedById: userId } }),
  ].reduce((sum, count) => sum + count, 0);

  if (history > 0) {
    if (employee.status === "active") await setEmployeeActive(tx, user, employeeId, false);
    return "deactivated" as const;
  }
  await tx.session.deleteMany({ where: { userId } });
  await tx.employee.delete({ where: { id: employeeId } });
  await tx.user.delete({ where: { id: userId } });
  await writeAudit(tx, {
    tableName: "employees",
    recordId: employeeId,
    action: "delete",
    oldValues: { name: employee.name, warehouseId: employee.warehouseId, userId },
    userId: user.userId,
  });
  return "deleted" as const;
}
