"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { TabItem } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

type ModuleTabsProps = { label: string; tabs: TabItem[] };

// Tab di atas halaman satu menu (Stok, Barang, Laporan Keuangan).
export function ModuleTabs(props: ModuleTabsProps) {
  return <ModuleTabList {...props} pathname={usePathname()} />;
}

// Versi tanpa sorotan tab aktif, ditampilkan sesaat sebelum alamat halaman terbaca.
// Di HP tab digulir mendatar di dalam wadahnya sendiri, halaman tidak ikut bergeser.
export function ModuleTabList({
  label,
  tabs,
  pathname,
}: ModuleTabsProps & { pathname: string | null }) {
  const current = activeHref(
    pathname,
    tabs.map((tab) => tab.href),
  );
  return (
    <nav aria-label={label} className="-mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max border-b">
        {tabs.map((tab) => {
          const active = tab.href === current;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex h-11 items-center border-b-2 px-fib-2 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
