import { Suspense } from "react";
import { connection } from "next/server";

import { Brand } from "@/components/layout/brand";
import { NotificationBellSlot } from "@/components/layout/notification-bell";
import { SidebarNav, SidebarNavList } from "@/components/layout/sidebar-nav";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import type { Role } from "@/generated/prisma/client";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAttentionItems, getOutletAttentionItems } from "@/server/services/attention";
import { todayKey } from "@/server/time";

type AppShellProps = { role: Role; children: React.ReactNode };

// Membaca sesi di dalam batas Suspense supaya kerangka halaman tetap tampil cepat.
// Pengguna yang belum login atau berbeda peran dialihkan dari sini.
async function UserSlot({ role }: { role: Role }) {
  const user = await requirePageUser(role);
  // Admin outlet melihat nama outletnya di kartu profil.
  const subtitle = role === "super_admin" ? "Super Admin" : `Admin outlet · ${user.warehouseName}`;
  return <UserMenu user={{ name: user.name, subtitle }} />;
}

// Lonceng notifikasi kedua peran: dihitung saat halaman diminta karena bergantung pada tanggal hari
// ini. Super Admin melihat semua outlet; admin outlet hanya outletnya sendiri.
async function Bell({ role }: { role: Role }) {
  const user = await requirePageUser(role);
  await connection();
  const items =
    role === "super_admin"
      ? await getAttentionItems(db, user, todayKey())
      : await getOutletAttentionItems(db, user, todayKey());
  // Dipasang di baris judul halaman (HeaderSlot).
  return <NotificationBellSlot items={items} />;
}

const cardSkeleton = <span className="h-14 rounded-lg bg-sidebar-foreground/10" aria-hidden />;

// Kerangka semua halaman setelah login: latar abu muda dengan kartu putih di atasnya, sidebar marun
// di kiri yang bisa dikecilkan sampai hanya ikon. Sistem dipakai dari laptop (keputusan user
// 6 Desember 2026).
export function AppShell({ role, children }: AppShellProps) {
  const isSuper = role === "super_admin";
  return (
    <div className="flex min-h-svh bg-canvas">
      {/* Hanya tampil saat difokus papan ketik: langsung ke isi tanpa melewati menu. */}
      <a
        href="#isi"
        className="sr-only z-50 rounded-lg bg-card text-sm font-medium text-primary ring-3 ring-ring/50 focus:not-sr-only focus:fixed focus:top-fib-1 focus:left-fib-1 focus:px-fib-2 focus:py-fib-1"
      >
        Lewati ke isi
      </a>
      <aside
        id="app-sidebar"
        data-sidebar-panel
        className="sticky top-0 flex h-svh w-[17rem] shrink-0 flex-col gap-fib-3 overflow-x-hidden bg-sidebar px-fib-2 py-fib-3 text-sidebar-foreground transition-[width] duration-250 ease-out motion-reduce:transition-none collapsed:w-[4.125rem]"
      >
        {/* Lebar kecil 66 px = 13 + 40 + 13: logo, ikon menu (baris 40 px), dan foto profil tepat di
            tengah tanpa berpindah tempat; yang bergerak hanya lebar sidebar. Tombol kecilkan/lebarkan
            selalu di baris paling atas. Saat sidebar kecil, tombol menimpa logo dan baru terlihat
            ketika logo disentuh kursor atau difokus keyboard. */}
        <div className="group/brand relative flex items-center justify-between gap-fib-1">
          <Brand href={isSuper ? "/super/dashboard" : "/outlet/dashboard"} onSidebar />
          <span className="shrink-0 rounded-lg collapsed:absolute collapsed:top-0 collapsed:left-0 collapsed:bg-sidebar collapsed:opacity-0 collapsed:transition-opacity collapsed:group-hover/brand:opacity-100 collapsed:has-focus-visible:opacity-100">
            <SidebarToggle controls="app-sidebar" />
          </span>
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
          <UserSlot role={role} />
        </Suspense>
      </aside>

      {/* @container: 100cqw di bawah ini = lebar area di kanan sidebar (ikut berubah saat sidebar
          dikecilkan). */}
      <div className="@container flex min-w-0 flex-1 flex-col">
        {/* Lonceng notifikasi dipasang ke baris judul halaman. */}
        <Suspense fallback={null}>
          <Bell role={role} />
        </Suspense>
        {/* --gutter: jarak kiri-kanan isi. Minimal 34 px; di monitor lebar membesar supaya isi paling
            lebar 89rem (1424 px) dan berada di tengah. Bilah simpan (actionBarClass) memakai nilai
            yang sama sebagai margin negatif, jadi tetap menempel dari tepi ke tepi. */}
        <main id="isi" tabIndex={-1} className="flex flex-1 flex-col gap-fib-3 px-(--gutter) py-fib-4 outline-none [--gutter:max(var(--spacing-fib-4),calc((100cqw-89rem)/2))]">
          {children}
        </main>
      </div>
    </div>
  );
}
