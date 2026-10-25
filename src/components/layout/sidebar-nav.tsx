"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { outletNav, superNav, type NavItem } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Menu aktif tampil sebagai kartu putih di atas latar abu.
const activeCard = "bg-card font-medium text-foreground shadow-sm ring-1 ring-black/5";
const groupLabel = "px-fib-2 text-xs tracking-wide text-muted-foreground uppercase";
const rowClass =
  "flex h-10 items-center gap-fib-2 rounded-lg px-fib-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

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
  // Menu induk ikut aktif di semua halaman submenunya.
  const current = activeHref(
    pathname,
    groups.flatMap((group) =>
      group.items.map((item) => ({
        href: item.href,
        match: item.children?.map((child) => child.href),
      })),
    ),
  );

  return (
    <nav aria-label="Menu utama" className="flex flex-col gap-fib-3">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-fib-1">
          <p className={groupLabel}>{group.label}</p>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.href}>
                {item.children ? (
                  <NavGroupItem
                    // Dipasang ulang saat pindah menu, supaya submenu yang aktif selalu terbuka.
                    key={String(item.href === current)}
                    item={item}
                    active={item.href === current}
                    pathname={pathname}
                    onNavigate={onNavigate}
                  />
                ) : (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={item.href === current ? "page" : undefined}
                    className={cn(
                      rowClass,
                      item.href === current
                        ? activeCard
                        : "text-muted-foreground hover:bg-black/[0.03] hover:text-foreground",
                    )}
                  >
                    <item.icon className="size-5 shrink-0" aria-hidden />
                    {item.title}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Menu dengan submenu (Stok, Barang, Laporan Keuangan). Terbuka otomatis saat salah satu
// halamannya dibuka; bisa dibuka-tutup lewat tombol panah.
function NavGroupItem({
  item,
  active,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  pathname: string | null;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(active);
  const children = item.children ?? [];
  const currentChild = activeHref(
    pathname,
    children.map((child) => child.href),
  );
  const listId = `submenu-${item.href.replaceAll("/", "-")}`;

  return (
    <>
      {/* Tombol panah menumpang di ujung kanan baris menu, supaya nama menu tetap satu baris. */}
      <div className="relative">
        <Link
          href={item.href}
          onClick={onNavigate}
          className={cn(
            rowClass,
            "pr-10 whitespace-nowrap",
            active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <item.icon className="size-5 shrink-0" aria-hidden />
          {item.title}
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${open ? "Tutup" : "Buka"} submenu ${item.title}`}
          className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-black/[0.04] hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <ChevronDown
            className={cn("size-4 transition-transform duration-200", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      {open ? (
        // Garis tegak di kiri menandai submenu milik menu di atasnya.
        <ul id={listId} className="mt-1 ml-[1.375rem] flex flex-col gap-0.5 border-l pl-fib-2">
          {children.map((child) => {
            const isCurrent = child.href === currentChild;
            return (
              <li key={child.href}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(
                    "flex min-h-9 items-center rounded-lg px-fib-2 py-1.5 text-sm leading-snug transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                    isCurrent
                      ? activeCard
                      : "text-muted-foreground hover:bg-black/[0.03] hover:text-foreground",
                  )}
                >
                  {child.title}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
