import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { employeeOf, workedHours } from "@/server/services/attendance";
import { computePayroll } from "@/server/services/payroll";
import {
  clockKey,
  fromDbDate,
  monthStartKey,
  todayKey,
  toDbDate,
  type DateKey,
} from "@/server/time";

// Absensi untuk karyawan sendiri: jam saja, tanpa tarif, upah, atau insentif, dan tanpa
// koordinat outlet (cukup nama dan radius).

export type OwnAttendanceDay = {
  date: DateKey;
  checkIn: string;
  checkOut: string | null;
  hours: number;
};

export async function getAttendanceSheet(tx: Tx, user: UserContext) {
  const employee = await employeeOf(tx, user);
  const today = todayKey();
  const rows = await tx.attendance.findMany({
    where: {
      employeeId: employee.id,
      date: { gte: toDbDate(monthStartKey(today)), lte: toDbDate(today) },
    },
    orderBy: { date: "desc" },
    select: { date: true, checkInAt: true, checkOutAt: true },
  });
  const history: OwnAttendanceDay[] = rows.map((row) => ({
    date: fromDbDate(row.date),
    checkIn: clockKey(row.checkInAt),
    checkOut: row.checkOutAt ? clockKey(row.checkOutAt) : null,
    hours: workedHours(row.checkInAt, row.checkOutAt),
  }));
  return {
    today,
    outletName: employee.warehouse.name,
    locationReady: employee.warehouse.latitude !== null,
    radius: employee.warehouse.geofenceRadius,
    current: history.find((row) => row.date === today) ?? null,
    history,
    monthHours: history.reduce((sum, row) => sum + row.hours, 0),
  };
}

// Detail karyawan untuk Super Admin: data karyawan, absensi sebulan beserta upah dan insentif.
export async function getEmployeeDetail(
  tx: Tx,
  user: UserContext,
  employeeId: number,
  range: { from: DateKey; to: DateKey },
) {
  assertSuperAdmin(user);
  const employee = await tx.employee.findUnique({
    where: { id: employeeId },
    include: {
      warehouse: { select: { name: true } },
      user: { select: { email: true, mustChangePassword: true, isActive: true } },
    },
  });
  if (!employee) return null;
  const [payroll] = await computePayroll(tx, user, { ...range, employeeId });
  return {
    id: employee.id,
    userId: employee.userId,
    name: employee.name,
    email: employee.user?.email ?? null,
    warehouseId: employee.warehouseId,
    outlet: employee.warehouse.name,
    mustChangePassword: employee.user?.mustChangePassword ?? false,
    accountActive: employee.user?.isActive ?? false,
    position: employee.position,
    type: employee.type,
    status: employee.status,
    startDate: employee.startDate ? fromDbDate(employee.startDate) : null,
    payroll: payroll ?? null,
  };
}
