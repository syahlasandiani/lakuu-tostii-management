import { Suspense } from "react";
import { connection } from "next/server";

import { Brand } from "@/components/layout/brand";
import { MobileNav, MobileNavList } from "@/components/layout/mobile-nav";
import { NotificationBell, NotificationBellSlot } from "@/components/layout/notification-bell";
import { SidebarNav, SidebarNavList } from "@/components/layout/sidebar-nav";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import type { Role } from "@/generated/prisma/client";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import { todayKey } from "@/server/time";

type AppShellProps = { role: Role; children: React.ReactNode };

// Membaca sesi di dalam batas Suspense supaya kerangka halaman tetap tampil cepat.
// Pengguna yang belum login atau berbeda peran dialihkan dari sini.
async function UserSlot({ role, variant }: { role: Role; variant: "sidebar" | "avatar" }) {
  const user = await requirePageUser(role);
  // Admin outlet melihat nama outletnya di kartu profil.
  const subtitle = role === "super_admin" ? "Super Admin" : `Admin outlet · ${user.warehouseName}`;
  return <UserMenu user={{ name: user.name, subtitle }} variant={variant} />;
}

// Lonceng Super Admin: dihitung saat halaman diminta karena bergantung pada tanggal hari ini.
async function SuperBell() {
  const user = await requirePageUser("super_admin");
  await connection();
  const items = await getAttentionItems(db, user, todayKey());
  return (
    <>
      {/* HP: di header atas. Laptop: di baris judul halaman. */}
      <NotificationBell items={items} />
      <NotificationBellSlot items={items} />
    </>
  );
}

const bellSkeleton = <span className="size-11 rounded-lg bg-black/5" aria-hidden />;
const avatarSkeleton = <span className="size-10 rounded-full bg-black/5" aria-hidden />;
const cardSkeleton = <span className="h-14 rounded-lg bg-black/5" aria-hidden />;

// Kerangka semua halaman setelah login: latar abu muda dengan kartu putih di atasnya.
// Laptop: sidebar di kiri, bisa dikecilkan sampai hanya ikon. HP: header di atas, navigasi di bawah.
export function AppShell({ role, children }: AppShellProps) {
  const isSuper = role === "super_admin";
  return (
    <div className="flex min-h-svh bg-canvas">
      <aside
        id="app-sidebar"
        data-sidebar-panel
        className="sticky top-0 hidden h-svh w-[17rem] shrink-0 flex-col gap-fib-3 overflow-x-hidden border-r px-fib-3 py-fib-3 transition-[width,padding] duration-200 ease-out lg:flex collapsed:w-[4.5rem] collapsed:px-fib-2"
      >
        <div className="flex items-center justify-between gap-fib-1 collapsed:flex-col">
          <Brand href={isSuper ? "/super/dashboard" : "/outlet/home"} />
          <SidebarToggle controls="app-sidebar" />
        </div>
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
        {/* Header hanya di HP. Di laptop, lonceng berada di baris judul halaman. */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-fib-2 border-b bg-canvas/95 px-fib-2 backdrop-blur sm:px-fib-3 lg:hidden">
          <Brand href={isSuper ? "/super/dashboard" : "/outlet/home"} />
          <div className="flex items-center gap-fib-1">
            {isSuper ? (
              <Suspense fallback={bellSkeleton}>
                <SuperBell />
              </Suspense>
            ) : null}
            {/* HP tidak punya sidebar, jadi profil tampil sebagai bulatan di header. */}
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
