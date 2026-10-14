"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser, homePathFor } from "@/server/auth/current-user";
import { createSession, deleteCurrentSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { BusinessError, type ActionResult } from "@/server/errors";
import { authenticate, changeOwnPassword } from "@/server/services/accounts";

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

  let destination: string;
  try {
    const user = await db.$transaction((tx) =>
      authenticate(tx, parsed.data.email, parsed.data.password),
    );
    await createSession(user.id, (await headers()).get("user-agent"));
    destination = user.mustChangePassword ? "/change-password" : homePathFor(user.role);
  } catch (error) {
    if (error instanceof BusinessError)
      return { ok: false, code: error.code, message: error.message };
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
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
    newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "Ulangi kata sandi baru dengan sama persis.",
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
    await db.$transaction((tx) => changeOwnPassword(tx, user.userId, parsed.data));
  } catch (error) {
    if (error instanceof BusinessError)
      return { ok: false, code: error.code, message: error.message };
    throw error;
  }
  redirect(homePathFor(user.role));
}
