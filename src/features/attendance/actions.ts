"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import {
  clockIn,
  clockOut,
  deleteAttendance,
  saveAttendance,
  setOutletLocation,
} from "@/server/services/attendance";
import { addPayRate, deletePayRate, updatePayRate } from "@/server/services/payroll";
import { isValidDateKey } from "@/server/time";

const dateKey = z.string().refine(isValidDateKey, "Tanggal belum benar.");
const reason = z.string().trim().min(3, "Tulis alasan koreksi.").max(300);
const amount = z.string().regex(/^\d{1,13}$/, "Nominal belum benar.");

function invalid(error: z.ZodError): Extract<ActionResult, { ok: false }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

function refresh() {
  revalidatePath("/outlet/attendance");
  revalidatePath("/outlet/home");
  revalidatePath("/super/finance", "layout");
  revalidatePath("/super/employees", "layout");
}

const positionSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0),
});

// Tombol absen masuk/pulang. Jam diambil dari server; lokasi HP diperiksa terhadap outlet.
export async function clockAction(
  kind: "in" | "out",
  position: z.input<typeof positionSchema>,
): Promise<ActionResult> {
  const parsed = positionSchema.safeParse(position);
  if (!parsed.success) {
    return { ok: false, code: "INVALID_INPUT", message: "Lokasi HP tidak terbaca. Coba lagi." };
  }
  const result = await runAction(async () => {
    const user = await requireActionUser("outlet_admin");
    await db.$transaction(async (tx) => {
      if (kind === "in") await clockIn(tx, user, parsed.data);
      else await clockOut(tx, user, parsed.data);
    });
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam belum benar.");
const saveSchema = z.object({
  employeeId: z.number().int().positive(),
  date: dateKey,
  checkIn: clock,
  checkOut: clock.nullable(),
  reason,
});

export async function saveAttendanceAction(
  input: z.input<typeof saveSchema>,
): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    return { changed: await db.$transaction((tx) => saveAttendance(tx, user, parsed.data)) };
  });
  if (result.ok) refresh();
  return result;
}

const deleteSchema = z.object({
  employeeId: z.number().int().positive(),
  date: dateKey,
  reason,
});

export async function deleteAttendanceAction(
  input: z.input<typeof deleteSchema>,
): Promise<ActionResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => deleteAttendance(tx, user, parsed.data));
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

const rateSchema = z.object({
  effectiveFrom: dateKey,
  permanentRate: amount,
  internRate: amount,
  incentive: amount,
  incentiveThreshold: amount,
});

export async function addPayRateAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = rateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => addPayRate(tx, user, parsed.data));
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

const rateUpdateSchema = rateSchema.extend({ originalFrom: dateKey });

export async function updatePayRateAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = rateUpdateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => updatePayRate(tx, user, parsed.data));
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

export async function deletePayRateAction(effectiveFrom: string): Promise<ActionResult> {
  const parsed = dateKey.safeParse(effectiveFrom);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => deletePayRate(tx, user, parsed.data));
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

const locationSchema = z.object({
  warehouseId: z.number().int().positive(),
  latitude: z
    .number()
    .min(-90, "Garis lintang -90 sampai 90.")
    .max(90, "Garis lintang -90 sampai 90."),
  longitude: z
    .number()
    .min(-180, "Garis bujur -180 sampai 180.")
    .max(180, "Garis bujur -180 sampai 180."),
  radius: z.number().int().min(20, "Radius minimal 20 m.").max(2000, "Radius maksimal 2.000 m."),
});

export async function setOutletLocationAction(
  input: z.input<typeof locationSchema>,
): Promise<ActionResult> {
  const parsed = locationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => setOutletLocation(tx, user, parsed.data));
    return undefined;
  });
  if (result.ok) {
    revalidatePath("/super/employees");
    revalidatePath("/outlet/attendance");
  }
  return result;
}
