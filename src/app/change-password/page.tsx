import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/layout/brand";
import { cardClass } from "@/components/shared/section-card";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Ganti kata sandi" };

async function Intro() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <p className="text-sm text-muted-foreground">
      {user.mustChangePassword
        ? `Halo ${user.name}. Ini login pertama Anda, jadi ganti dulu kata sandi sementara dari Super Admin.`
        : `Halo ${user.name}. Masukkan kata sandi lama, lalu kata sandi baru.`}
    </p>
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
          <h1 className="text-xl">Ganti kata sandi</h1>
          <Suspense fallback={<p className="h-10 rounded bg-black/5" />}>
            <Intro />
          </Suspense>
        </div>
        <ChangePasswordForm />
      </div>
    </main>
  );
}
