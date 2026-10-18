import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import type { Role } from "@/generated/prisma/client";
import { readSession } from "@/server/auth/session";
import { BusinessError } from "@/server/errors";

// Konteks pengguna yang dipakai semua fungsi layanan untuk memeriksa izin.
export type UserContext = {
  userId: number;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  // Hanya untuk admin outlet: outlet dari data karyawannya, usaha dari outletnya.
  businessId: number | null;
  businessName: string | null;
  warehouseId: number | null;
  warehouseName: string | null;
};

// Dibaca sekali per permintaan.
export const getCurrentUser = cache(async (): Promise<UserContext | null> => {
  const session = await readSession();
  if (!session) return null;
  const { user } = session;
  const warehouse = user.employee?.warehouse ?? null;
  const business = warehouse?.business ?? null;
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    businessId: business?.id ?? null,
    businessName: business?.name ?? null,
    warehouseId: warehouse?.id ?? null,
    warehouseName: warehouse?.name ?? null,
  };
});

export function homePathFor(role: Role) {
  return role === "super_admin" ? "/super/dashboard" : "/outlet/home";
}

// Untuk halaman: belum login dialihkan ke /login, peran lain dialihkan ke berandanya sendiri.
export async function requirePageUser(role?: Role): Promise<UserContext> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (role && user.role !== role) redirect(homePathFor(user.role));
  return user;
}

// Untuk Server Action: tidak mengalihkan, tetapi menolak dengan galat bisnis.
export async function requireActionUser(role?: Role): Promise<UserContext> {
  const user = await getCurrentUser();
  if (!user) throw new BusinessError("UNAUTHORIZED");
  if (role && user.role !== role) throw new BusinessError("UNAUTHORIZED");
  return user;
}
