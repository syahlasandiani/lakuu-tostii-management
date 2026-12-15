import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/layout/brand";
import { cardClass } from "@/components/shared/section-card";
import { logoutAction } from "@/features/auth/actions";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Ganti Kata Sandi" };

async function Intro() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Login pertama: kata sandi sementara dari Super Admin wajib diganti dulu.
  if (!user.mustChangePassword) return null;
  return <p className="text-sm text-muted-foreground">Ganti kata sandi sementara Anda.</p>;
}

// Login pertama: akun yang salah bisa ditinggalkan, karena halaman lain belum bisa dibuka.
async function ForcedExit() {
  const user = await getCurrentUser();
  if (!user?.mustChangePassword) return null;
  return (
    <form action={logoutAction} className="text-center">
      <button
        type="submit"
        className="rounded-sm text-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Bukan akun Anda? Keluar
      </button>
    </form>
  );
}

export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-canvas px-fib-2 py-fib-5 sm:px-fib-3">
      <div
        className={cn(
          cardClass,
          "flex w-full max-w-md animate-rise flex-col gap-fib-4 p-fib-3 sm:p-fib-4",
        )}
      >
        <BrandLogo />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl">Ganti Kata Sandi</h1>
          <Suspense fallback={null}>
            <Intro />
          </Suspense>
        </div>
        <ChangePasswordForm />
        <Suspense fallback={null}>
          <ForcedExit />
        </Suspense>
      </div>
    </main>
  );
}
