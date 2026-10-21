"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

import { financeTabs } from "@/config/navigation";
import { cn } from "@/lib/utils";

// Tab di dalam menu Laporan Keuangan, berbentuk garis bawah supaya berbeda dari tombol filter.
// Bulan yang sedang dilihat ikut dibawa saat pindah tab.
export function FinanceTabs({ active, month }: { active: string; month: string }) {
  const activeRef = useRef<HTMLAnchorElement>(null);
  // Di HP baris tab bisa digulir; tab aktif digeser supaya terlihat.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <nav
      aria-label="Laporan Keuangan"
      className="-mx-fib-2 overflow-x-auto border-b px-fib-2 sm:mx-0 sm:px-0"
    >
      <div className="flex w-max gap-fib-3">
        {financeTabs.map((tab) => {
          const current = tab.href === active;
          return (
            <Link
              key={tab.href}
              ref={current ? activeRef : undefined}
              href={`${tab.href}?month=${month}`}
              aria-current={current ? "page" : undefined}
              className={cn(
                "-mb-px flex h-11 items-center border-b-2 text-sm whitespace-nowrap transition-colors outline-none focus-visible:text-foreground",
                current
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.title}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
