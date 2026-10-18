"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { outletMobileNav, superMobileNav } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Navigasi bawah untuk HP.
export function MobileNav({ area }: { area: "super" | "outlet" }) {
  return <MobileNavList area={area} pathname={usePathname()} />;
}

// Versi tanpa sorotan menu aktif, ditampilkan sesaat sebelum alamat halaman terbaca.
export function MobileNavList({
  area,
  pathname,
}: {
  area: "super" | "outlet";
  pathname: string | null;
}) {
  const items = area === "super" ? superMobileNav : outletMobileNav;
  const current = activeHref(
    pathname,
    items.map((item) => item.href),
  );

  return (
    <nav
      aria-label="Menu utama"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-4 px-fib-1">
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-fib-1 text-xs transition-colors",
                  active
                    ? "font-medium text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-[3.4375rem] items-center justify-center rounded-full transition-colors",
                    active && "bg-primary-soft",
                  )}
                >
                  <item.icon className="size-5" aria-hidden />
                </span>
                {item.shortTitle}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
