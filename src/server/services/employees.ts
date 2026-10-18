import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { generateTemporaryPassword, hashPassword } from "@/server/auth/password";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { toDbDate, type DateKey } from "@/server/time";

type EmployeeFields = { name: string; warehouseId: number; position: string; startDate: DateKey };

// Karyawan hanya bekerja di outlet (Tostii, Lakuu FIB, Lakuu Soedarto), tidak di Pusat.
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
      startDate: before.startDate,
    },
    newValues: {
      name: after.name,
      warehouseId: after.warehouseId,
      position: after.position,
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
