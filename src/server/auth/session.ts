import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import { db } from "@/server/db";

export const SESSION_COOKIE = "lt_session";

const lifetimeHours = Number(process.env.SESSION_LIFETIME_HOURS ?? 168);

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Membuat sesi baru: token acak 32 byte di cookie, hanya hash-nya yang disimpan di database.
export async function createSession(userId: number, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + lifetimeHours * 60 * 60 * 1000);
  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, userAgent },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

// Membaca sesi dari cookie. Sesi kedaluwarsa atau milik akun nonaktif dianggap tidak ada.
export async function readSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          employee: {
            select: {
              status: true,
              business: {
                select: {
                  id: true,
                  name: true,
                  warehouses: {
                    where: { type: "outlet" },
                    select: { id: true, name: true },
                    orderBy: { id: "asc" },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!session) return null;

  const user = session.user;
  const employeeInactive = user.employee?.status === "inactive";
  if (session.expiresAt <= new Date() || !user.isActive || employeeInactive) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return { sessionId: session.id, user };
}

export async function deleteCurrentSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  store.delete(SESSION_COOKIE);
}
