"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { mainNav } from "@/config/navigation";
import { cn } from "@/lib/utils";

const sections = mainNav.find((item) => item.href === "/stock")?.children ?? [];

// Sub-menu Kelola Stok untuk HP. Di laptop sub-menu ini ada di sidebar.
export function StockSectionTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Bagian Kelola Stok"
      className="flex gap-1 rounded-lg bg-black/[0.04] p-1 lg:hidden"
    >
      {sections.map((section) => {
        const active = pathname === section.href;
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 flex-1 items-center justify-center rounded-md text-sm transition-colors",
              active
                ? "bg-card font-medium shadow-sm ring-1 ring-black/5"
                : "text-muted-foreground",
            )}
          >
            {section.title}
          </Link>
        );
      })}
    </nav>
  );
}
