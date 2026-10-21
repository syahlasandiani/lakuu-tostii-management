import { Suspense } from "react";
import { Search, Store } from "lucide-react";

import { Brand } from "@/components/layout/brand";
import { MobileNav, MobileNavList } from "@/components/layout/mobile-nav";
import { SidebarNav, SidebarNavList } from "@/components/layout/sidebar-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Input } from "@/components/ui/input";
import type { Role } from "@/generated/prisma/client";
import { requirePageUser } from "@/server/auth/current-user";

type AppShellProps = { role: Role; children: React.ReactNode };

// Membaca sesi di dalam batas Suspense supaya kerangka halaman tetap tampil cepat.
// Pengguna yang belum login atau berbeda peran dialihkan dari sini.
async function UserSlot({ role, variant }: { role: Role; variant: "sidebar" | "avatar" }) {
  const user = await requirePageUser(role);
  const subtitle = role === "super_admin" ? "Super Admin" : "Admin outlet";
  return <UserMenu user={{ name: user.name, subtitle }} variant={variant} />;
}

// Nama outlet di header admin outlet, di posisi kotak cari milik Super Admin.
async function OutletHeading() {
  const user = await requirePageUser("outlet_admin");
  return (
    <span className="inline-flex h-11 items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs">
      <Store className="size-4 text-primary" aria-hidden />
      {user.warehouseName}
    </span>
  );
}

const avatarSkeleton = <span className="size-10 rounded-full bg-black/5" aria-hidden />;
const cardSkeleton = <span className="h-14 rounded-lg bg-black/5" aria-hidden />;

// Kerangka semua halaman setelah login: latar abu muda dengan kartu putih di atasnya.
// Laptop: sidebar di kiri. HP: header di atas, navigasi di bawah.
export function AppShell({ role, children }: AppShellProps) {
  const isSuper = role === "super_admin";
  return (
    <div className="flex min-h-svh bg-canvas">
      <aside className="sticky top-0 hidden h-svh w-[17rem] shrink-0 flex-col gap-fib-3 border-r px-fib-3 py-fib-3 lg:flex">
        <Brand href={isSuper ? "/super/dashboard" : "/outlet/home"} />
        {/* Bagian bawah memudar sebagai tanda menu masih bisa digulir di layar pendek. */}
        <div className="-mx-fib-1 flex-1 overflow-y-auto px-fib-1 pb-fib-4 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]">
          {/* Alamat halaman dibaca di browser; halaman beralamat dinamis membutuhkan batas Suspense. */}
          <Suspense
            fallback={<SidebarNavList area={isSuper ? "super" : "outlet"} pathname={null} />}
          >
            <SidebarNav area={isSuper ? "super" : "outlet"} />
          </Suspense>
        </div>
        {/* Profil di pojok kiri bawah sidebar (laptop), untuk kedua peran. */}
        <Suspense fallback={cardSkeleton}>
          <UserSlot role={role} variant="sidebar" />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-fib-2 border-b bg-canvas/95 px-fib-2 backdrop-blur sm:px-fib-3 lg:h-[4.5rem] lg:px-fib-4">
          <div className="lg:hidden">
            <Brand href={isSuper ? "/super/dashboard" : "/outlet/home"} />
          </div>
          {isSuper ? (
            // Pencarian membuka Stok saat ini dengan kata kunci terisi.
            <form action="/super/stock" role="search" className="relative hidden w-80 lg:block">
              <Input
                type="search"
                name="q"
                placeholder="Cari barang"
                aria-label="Cari barang di stok"
                autoComplete="off"
                className="h-11 pr-10"
              />
              <Search
                className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
            </form>
          ) : (
            <div className="hidden lg:block">
              <Suspense fallback={null}>
                <OutletHeading />
              </Suspense>
            </div>
          )}
          {/* HP tidak punya sidebar, jadi profil tampil sebagai bulatan di header. */}
          <div className="lg:hidden">
            <Suspense fallback={avatarSkeleton}>
              <UserSlot role={role} variant="avatar" />
            </Suspense>
          </div>
        </header>
        <main className="stagger flex flex-1 flex-col gap-fib-3 px-fib-2 pt-fib-3 pb-28 sm:px-fib-3 lg:px-fib-4 lg:py-fib-4">
          {children}
        </main>
      </div>
      <Suspense fallback={<MobileNavList area={isSuper ? "super" : "outlet"} pathname={null} />}>
        <MobileNav area={isSuper ? "super" : "outlet"} />
      </Suspense>
    </div>
  );
}
