import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/layout/brand";
import { cardClass } from "@/components/shared/section-card";
import { siteConfig } from "@/config/site";
import { LoginBackdrop } from "@/features/auth/components/login-backdrop";
import { LoginForm } from "@/features/auth/components/login-form";
import { cn } from "@/lib/utils";
import { getCurrentUser, homePathFor } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Masuk" };

// Pengguna yang sudah login langsung dibawa ke berandanya.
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
        <span className="relative flex animate-rise items-center gap-fib-2">
          <span className="flex size-10 items-center justify-center rounded-lg bg-cream text-sm font-semibold text-primary">
            LT
          </span>
          <span className="text-sm font-semibold">{siteConfig.name}</span>
        </span>
        <div className="relative flex flex-col gap-fib-2">
          <h2 className="animate-rise text-2xl [animation-delay:120ms] xl:text-3xl">
            Stok dan laporan harian, tercatat di satu tempat.
          </h2>
          <p className="max-w-sm animate-rise text-primary-foreground/70 [animation-delay:200ms]">
            Gudang Pusat, Tostii, dan Lakuu memakai catatan yang sama, jadi tidak ada lagi angka
            yang ditulis dua kali.
          </p>
        </div>
        <p className="relative animate-fade text-xs text-primary-foreground/60 [animation-delay:400ms]">
          Khusus pengguna internal.
        </p>
      </aside>

      {/* Latar dan kartu sama dengan bagian dalam aplikasi. */}
      <main className="flex items-center justify-center px-fib-2 py-fib-5 sm:px-fib-3">
        <div
          className={cn(
            cardClass,
            "flex w-full max-w-md animate-rise flex-col gap-fib-4 p-fib-3 [animation-delay:160ms] sm:p-fib-4",
          )}
        >
          <BrandLogo className="lg:hidden" />
          <div className="flex flex-col gap-1">
            <h1 className="text-xl">Masuk</h1>
            <p className="text-sm text-muted-foreground">
              Masuk dengan akun yang diberikan Super Admin.
            </p>
          </div>
          <LoginForm />
          <Suspense fallback={null}>
            <RedirectIfSignedIn />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
