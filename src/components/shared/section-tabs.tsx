"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { sectionTabs, type SectionKey } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Tab halaman di dalam satu menu (misalnya Pengiriman: Kiriman · Permintaan), tepat di bawah judul.
// Bentuknya garis bawah, sengaja berbeda dari kontrol segmen (pilihan lokasi, tampilan, bulan), supaya
// pindah halaman tidak tertukar dengan menyaring isi halaman.
export function SectionTabs({ section }: { section: SectionKey }) {
  const tabs = sectionTabs[section];
  const current = activeHref(usePathname(), tabs);

  return (
    <nav aria-label="Halaman di menu ini" className="-mt-fib-1 border-b">
      <ul className="-mb-px flex gap-fib-3 overflow-x-auto [scrollbar-width:none]">
        {tabs.map((tab) => {
          const active = tab.href === current;
          return (
            <li key={tab.href} className="shrink-0">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center border-b-2 text-sm font-medium whitespace-nowrap rounded-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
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
