import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/layout/brand";
import { LogoMark } from "@/components/layout/logo-mark";
import { cardClass } from "@/components/shared/section-card";
import { siteConfig } from "@/config/site";
import { LoginBackdrop } from "@/features/auth/components/login-backdrop";
import { LoginForm } from "@/features/auth/components/login-form";
import { cn } from "@/lib/utils";
import { getCurrentUser, homePathFor } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Masuk" };

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : homePathFor(user.role));
  return null;
}

export default function LoginPage() {
  return (
    // Laptop: panel merek dan form dibagi menurut golden ratio (38,2% : 61,8%).
    <div className="grid min-h-svh bg-canvas lg:grid-cols-[38.2fr_61.8fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-fib-5 text-primary-foreground lg:flex">
        <LoginBackdrop />
        <span className="relative flex items-center gap-fib-2">
          <LogoMark variant="light" />
          <span className="text-sm font-semibold">{siteConfig.name}</span>
        </span>
        <p className="relative text-xs text-primary-foreground/60">Pusat · Tostii · Lakuu</p>
      </aside>

      {/* Latar dan kartu sama dengan bagian dalam aplikasi. */}
      <main className="flex items-center justify-center px-fib-2 py-fib-5 sm:px-fib-3">
        <div
          className={cn(
            cardClass,
            "flex w-full max-w-md animate-rise flex-col gap-fib-4 p-fib-3 sm:p-fib-4",
          )}
        >
          <BrandLogo className="lg:hidden" />
          <h1 className="text-xl">Masuk</h1>
          <LoginForm />
          <Suspense fallback={null}>
            <RedirectIfSignedIn />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
