"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { outletNav, superNav } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Menu aktif tampil sebagai kartu putih di atas latar abu.
const activeCard = "bg-card font-medium text-foreground shadow-sm ring-1 ring-black/5";
const groupLabel = "px-fib-2 text-xs tracking-wide text-muted-foreground uppercase";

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
  const current = activeHref(
    pathname,
    groups.flatMap((group) => group.items.map((item) => item.href)),
  );

  return (
    <nav aria-label="Menu utama" className="flex flex-col gap-fib-2">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-fib-1">
          <p className={groupLabel}>{group.label}</p>
          <div className="flex flex-col gap-1">
            {group.items.map((item) => {
              const active = item.href === current;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    // Fokus hanya terlihat saat memakai keyboard, supaya menu aktif selalu tampil sama.
                    "flex h-9 items-center gap-fib-2 rounded-lg px-fib-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                    active ? activeCard : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <item.icon className="size-5 shrink-0" aria-hidden />
                  {item.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
