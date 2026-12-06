"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useSidebarCollapsed } from "@/components/layout/sidebar-toggle";
import { useSlidingIndicator } from "@/components/shared/use-sliding-indicator";
import { outletNav, superNav } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Warna mengikuti token sidebar (marun, teks putih); menu aktif bertulisan marun di atas sorotan
// putih. Sorotan itu satu elemen yang bergeser antarmenu (useSlidingIndicator); latar putih milik
// menu sendiri hanya dipakai sampai sorotan terpasang.
const activeCard =
  "bg-sidebar-accent font-medium text-sidebar-accent-foreground group-data-[indicator=on]/nav:bg-transparent";
const idleRow =
  "text-sidebar-foreground/75 hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground";
const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/50";
// Saat sidebar dikecilkan, ikon tidak berpindah ke samping: jarak kiri baris tetap, hanya lebar
// sidebar yang menyusut dan tulisan memudar (tetap terbaca pembaca layar). Nama kelompok memudar
// sambil tingginya menyusut (grid 1fr → 0fr), jadi ikon bergeser naik dengan halus, tidak melompat.
const fade = "transition-opacity duration-200 ease-out collapsed:opacity-0";
const groupLabelWrap =
  "grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none collapsed:grid-rows-[0fr] collapsed:opacity-0";
const groupLabel =
  "px-2.5 pb-fib-1 text-xs tracking-wide whitespace-nowrap text-sidebar-foreground/55 uppercase";
const rowClass = cn(
  "relative flex h-10 items-center gap-fib-2 overflow-hidden rounded-lg px-2.5 text-sm transition-colors duration-200",
  focusRing,
);
const labelClass = cn("overflow-hidden whitespace-nowrap", fade);

// Menerima nama wilayah, bukan daftar menu: ikon tidak bisa dikirim dari server ke komponen browser.
export function SidebarNav({ area }: { area: "super" | "outlet" }) {
  return <SidebarNavList area={area} pathname={usePathname()} />;
}

// Versi tanpa sorotan menu aktif, ditampilkan sesaat sebelum alamat halaman terbaca.
export function SidebarNavList({
  area,
  pathname,
  onNavigate,
}: {
  area: "super" | "outlet";
  pathname: string | null;
  // Dipanggil saat menu dipilih (misalnya untuk menutup laci menu di HP).
  onNavigate?: () => void;
}) {
  const groups = area === "super" ? superNav : outletNav;
  // Nama menu muncul sebagai keterangan saat ikon disorot di sidebar yang dikecilkan.
  const collapsed = useSidebarCollapsed();
  // Menu yang baru ditekan langsung tersorot, tanpa menunggu halamannya selesai dimuat.
  const [pending, setPending] = useState<{ href: string; from: string | null } | null>(null);
  const path = pending && pending.from === pathname ? pending.href : pathname;
  const go = (href: string) => {
    setPending({ href, from: pathname });
    onNavigate?.();
  };
  const nav = useRef<HTMLElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  useSlidingIndicator(
    nav,
    highlight,
    collapsed ? "[data-nav-target-collapsed]" : "[data-nav-target]",
    path ?? "",
  );
  // Menu ikut aktif di semua halaman tabnya.
  const current = activeHref(
    path,
    groups.flatMap((group) => group.items),
  );

  return (
    <nav ref={nav} aria-label="Menu utama" className="group/nav relative flex flex-col gap-fib-3">
      <span
        ref={highlight}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 rounded-lg bg-sidebar-accent opacity-0 transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
      />
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col">
          <div className={groupLabelWrap}>
            <div className="min-h-0 overflow-hidden">
              <p className={groupLabel}>{group.label}</p>
            </div>
          </div>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => go(item.href)}
                  aria-current={item.href === current ? "page" : undefined}
                  data-nav-target={item.href === current || undefined}
                  data-nav-target-collapsed={item.href === current || undefined}
                  title={collapsed ? item.title : undefined}
                  className={cn(rowClass, item.href === current ? activeCard : idleRow)}
                >
                  <item.icon className="size-5 shrink-0" aria-hidden />
                  <span className={labelClass}>{item.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
