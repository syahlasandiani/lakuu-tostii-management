import "server-only";

import {
  ATTENDANCE_ROUNDING_MINUTES,
  MAX_ACCURACY_ALLOWANCE,
  MAX_LOCATION_ACCURACY,
} from "@/config/attendance";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { nextDateKey, todayKey, toDbDate, zonedDateTime, type DateKey } from "@/server/time";

export type Position = { latitude: number; longitude: number; accuracy: number };

// Lama kerja dalam jam, dibulatkan ke bawah per ATTENDANCE_ROUNDING_MINUTES (asumsi, lihat config).
// Absen yang belum ditutup (belum pulang) bernilai 0.
export function workedHours(checkInAt: Date, checkOutAt: Date | null) {
  if (!checkOutAt) return 0;
  const minutes = Math.floor((checkOutAt.getTime() - checkInAt.getTime()) / 60_000);
  const rounded = Math.floor(minutes / ATTENDANCE_ROUNDING_MINUTES) * ATTENDANCE_ROUNDING_MINUTES;
  return Math.max(0, rounded) / 60;
}

// Jarak dua titik di permukaan bumi (meter), rumus haversine.
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

function assertPosition(position: Position) {
  const valid =
    Number.isFinite(position.latitude) &&
    Number.isFinite(position.longitude) &&
    Number.isFinite(position.accuracy) &&
    Math.abs(position.latitude) <= 90 &&
    Math.abs(position.longitude) <= 180 &&
    position.accuracy >= 0;
  if (!valid) throw new BusinessError("INVALID_INPUT", "Lokasi HP tidak terbaca.");
}

// Karyawan yang login (admin outlet), harus aktif.
export async function employeeOf(tx: Tx, user: UserContext) {
  if (user.role !== "outlet_admin") throw new BusinessError("UNAUTHORIZED");
  const employee = await tx.employee.findUnique({
    where: { userId: user.userId },
    include: { warehouse: true },
  });
  if (!employee || employee.status !== "active") throw new BusinessError("NOT_EMPLOYEE");
  return employee;
}

// Tombol absen hanya bisa dipakai di sekitar outlet tempat karyawan terdaftar.
async function checkLocation(tx: Tx, user: UserContext, position: Position) {
  const employee = await employeeOf(tx, user);
  assertPosition(position);
  const { latitude, longitude, geofenceRadius } = employee.warehouse;
  if (latitude === null || longitude === null) throw new BusinessError("OUTLET_LOCATION_NOT_SET");
  if (position.accuracy > MAX_LOCATION_ACCURACY) {
    throw new BusinessError(
      "LOCATION_INACCURATE",
      `Lokasi HP kurang akurat (±${Math.round(position.accuracy)} m). Coba lagi di dekat pintu atau jendela, dan pastikan GPS menyala.`,
    );
  }
  const distance = distanceMeters(position, {
    latitude: latitude.toNumber(),
    longitude: longitude.toNumber(),
  });
  const allowed = geofenceRadius + Math.min(position.accuracy, MAX_ACCURACY_ALLOWANCE);
  if (distance > allowed) {
    throw new BusinessError(
      "OUTSIDE_GEOFENCE",
      `Anda sekitar ${Math.round(distance)} m dari ${employee.warehouse.name}. Absen hanya bisa dalam ${geofenceRadius} m dari outlet.`,
      { distance: Math.round(distance) },
    );
  }
  return { employee, distance: Math.round(distance) };
}

// Absen masuk: jam diambil dari server saat tombol ditekan, sekali per tanggal.
export async function clockIn(tx: Tx, user: UserContext, position: Position, now = new Date()) {
  const { employee, distance } = await checkLocation(tx, user, position);
  const date = todayKey(now);
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
  const existing = await tx.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: toDbDate(date) } },
  });
  if (existing) {
    throw new BusinessError(existing.checkOutAt ? "ATTENDANCE_LOCKED" : "ALREADY_CLOCKED_IN");
  }
  const row = await tx.attendance.create({
    data: {
      employeeId: employee.id,
      date: toDbDate(date),
      checkInAt: now,
      checkInLatitude: position.latitude.toFixed(6),
      checkInLongitude: position.longitude.toFixed(6),
      checkInAccuracy: Math.round(position.accuracy),
      checkInDistance: distance,
      createdById: user.userId,
    },
  });
  await writeAudit(tx, {
    tableName: "attendances",
    recordId: row.id,
    action: "create",
    newValues: { date, checkInAt: now, distance, accuracy: Math.round(position.accuracy) },
    userId: user.userId,
  });
  return row;
}

// Absen pulang di hari yang sama. Lupa pulang sampai lewat tengah malam: dikoreksi Super Admin.
export async function clockOut(tx: Tx, user: UserContext, position: Position, now = new Date()) {
  const { employee, distance } = await checkLocation(tx, user, position);
  const date = todayKey(now);
  const row = await tx.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: toDbDate(date) } },
  });
  if (!row) throw new BusinessError("NOT_CLOCKED_IN");
  if (row.checkOutAt) throw new BusinessError("ATTENDANCE_LOCKED");
  await tx.attendance.update({
    where: { id: row.id },
    data: {
      checkOutAt: now,
      checkOutLatitude: position.latitude.toFixed(6),
      checkOutLongitude: position.longitude.toFixed(6),
      checkOutAccuracy: Math.round(position.accuracy),
      checkOutDistance: distance,
    },
  });
  await writeAudit(tx, {
    tableName: "attendances",
    recordId: row.id,
    action: "update",
    newValues: { checkOutAt: now, distance, accuracy: Math.round(position.accuracy) },
    userId: user.userId,
  });
}

export type ClockTimes = { checkIn: string; checkOut: string | null };

// Jam "HH:MM" pada tanggal itu menjadi waktu; pulang harus setelah masuk dan sebelum tengah malam.
function toTimes(date: DateKey, times: ClockTimes) {
  const pattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!pattern.test(times.checkIn) || (times.checkOut !== null && !pattern.test(times.checkOut))) {
    throw new BusinessError("INVALID_HOURS");
  }
  const checkInAt = zonedDateTime(date, times.checkIn);
  const checkOutAt = times.checkOut === null ? null : zonedDateTime(date, times.checkOut);
  if (checkOutAt && checkOutAt <= checkInAt) throw new BusinessError("INVALID_HOURS");
  if (checkOutAt && checkOutAt >= zonedDateTime(nextDateKey(date), "00:00")) {
    throw new BusinessError("INVALID_HOURS");
  }
  return { checkInAt, checkOutAt };
}

async function assertCorrectable(tx: Tx, user: UserContext, date: DateKey, reason: string) {
  assertSuperAdmin(user);
  if (reason.trim().length < 3) throw new BusinessError("REASON_REQUIRED");
  if (date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
}

// Isi atau koreksi absensi oleh Super Admin (misalnya lupa absen pulang), alasan wajib.
// Lokasi tidak diisi untuk isian Super Admin. Tanpa perubahan tidak menulis log.
export async function saveAttendance(
  tx: Tx,
  user: UserContext,
  input: { employeeId: number; date: DateKey; reason: string } & ClockTimes,
) {
  await assertCorrectable(tx, user, input.date, input.reason);
  const { checkInAt, checkOutAt } = toTimes(input.date, input);
  const employee = await tx.employee.findUnique({ where: { id: input.employeeId } });
  if (!employee) throw new BusinessError("NOT_FOUND");
  const key = { employeeId_date: { employeeId: input.employeeId, date: toDbDate(input.date) } };
  const before = await tx.attendance.findUnique({ where: key });
  if (
    before &&
    before.checkInAt.getTime() === checkInAt.getTime() &&
    (before.checkOutAt?.getTime() ?? null) === (checkOutAt?.getTime() ?? null)
  ) {
    return false;
  }

  const row = await tx.attendance.upsert({
    where: key,
    update: { checkInAt, checkOutAt },
    create: {
      employeeId: input.employeeId,
      date: toDbDate(input.date),
      checkInAt,
      checkOutAt,
      createdById: user.userId,
    },
  });
  await writeAudit(tx, {
    tableName: "attendances",
    recordId: row.id,
    action: before ? "update" : "create",
    oldValues: before ? { checkInAt: before.checkInAt, checkOutAt: before.checkOutAt } : null,
    newValues: { date: input.date, checkInAt, checkOutAt },
    reason: input.reason.trim(),
    userId: user.userId,
  });
  return true;
}

export async function deleteAttendance(
  tx: Tx,
  user: UserContext,
  input: { employeeId: number; date: DateKey; reason: string },
) {
  await assertCorrectable(tx, user, input.date, input.reason);
  const before = await tx.attendance.findUnique({
    where: { employeeId_date: { employeeId: input.employeeId, date: toDbDate(input.date) } },
  });
  if (!before) throw new BusinessError("NOT_FOUND");
  await tx.attendance.delete({ where: { id: before.id } });
  await writeAudit(tx, {
    tableName: "attendances",
    recordId: before.id,
    action: "delete",
    oldValues: { date: input.date, checkInAt: before.checkInAt, checkOutAt: before.checkOutAt },
    reason: input.reason.trim(),
    userId: user.userId,
  });
}

// Lokasi outlet untuk absensi, diatur Super Admin (misalnya dengan berdiri di outlet).
export async function setOutletLocation(
  tx: Tx,
  user: UserContext,
  input: { warehouseId: number; latitude: number; longitude: number; radius: number },
) {
  assertSuperAdmin(user);
  const outlet = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!outlet || outlet.type !== "outlet") throw new BusinessError("NOT_FOUND");
  assertPosition({ ...input, accuracy: 0 });
  if (!Number.isInteger(input.radius) || input.radius < 20 || input.radius > 2000) {
    throw new BusinessError("INVALID_INPUT", "Radius 20 sampai 2.000 meter.");
  }
  await tx.warehouse.update({
    where: { id: outlet.id },
    data: {
      latitude: input.latitude.toFixed(6),
      longitude: input.longitude.toFixed(6),
      geofenceRadius: input.radius,
    },
  });
  await writeAudit(tx, {
    tableName: "warehouses",
    recordId: outlet.id,
    action: "update",
    oldValues: {
      latitude: outlet.latitude,
      longitude: outlet.longitude,
      geofenceRadius: outlet.geofenceRadius,
    },
    newValues: {
      latitude: input.latitude,
      longitude: input.longitude,
      geofenceRadius: input.radius,
    },
    userId: user.userId,
  });
}
