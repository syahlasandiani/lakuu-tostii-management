"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser, homePathFor } from "@/server/auth/current-user";
import { createSession, deleteCurrentSession, readSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { BusinessError, type ActionResult } from "@/server/errors";
import {
  assertLoginAllowed,
  authenticate,
  changeOwnPassword,
  recordLoginAttempt,
} from "@/server/services/accounts";

const loginSchema = z.object({
  email: z.string().trim().email("Format email belum benar."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export async function loginAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, code: "INVALID_INPUT", message: parsed.error.issues[0].message };
  }

  const requestHeaders = await headers();
  // IP pertama dari proxy; di laptop pengembangan biasanya tidak ada, jadi semua dianggap satu IP.
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip") ||
    "unknown";
  const attempt = { email: parsed.data.email, ip };

  let destination: string;
  try {
    await assertLoginAllowed(db, attempt.email, ip);
    const user = await db.$transaction((tx) =>
      authenticate(tx, parsed.data.email, parsed.data.password),
    );
    await recordLoginAttempt(db, { ...attempt, succeeded: true });
    await createSession(user.id, requestHeaders.get("user-agent"));
    destination = user.mustChangePassword ? "/change-password" : homePathFor(user.role);
  } catch (error) {
    if (error instanceof BusinessError) {
      if (error.code === "INVALID_CREDENTIALS") {
        await recordLoginAttempt(db, { ...attempt, succeeded: false });
      }
      return { ok: false, code: error.code, message: error.message };
    }
    throw error;
  }
  redirect(destination);
}

export async function logoutAction() {
  await deleteCurrentSession();
  redirect("/login");
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi lama wajib diisi."),
    newPassword: z.string().min(8, "Kata sandi minimal 8 karakter."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "Kata sandi baru tidak sama dengan ulangannya.",
  });

export async function changePasswordAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, code: "INVALID_INPUT", message: parsed.error.issues[0].message };
  }
  try {
    const session = await readSession();
    await db.$transaction((tx) =>
      changeOwnPassword(tx, user.userId, parsed.data, session?.sessionId),
    );
  } catch (error) {
    if (error instanceof BusinessError)
      return { ok: false, code: error.code, message: error.message };
    throw error;
  }
  redirect(homePathFor(user.role));
}
