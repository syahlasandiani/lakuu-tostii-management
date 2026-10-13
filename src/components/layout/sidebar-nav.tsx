"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { mainNav } from "@/config/navigation";
import { isActivePath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Menu aktif tampil sebagai kartu putih di atas latar abu.
const activeCard = "bg-card font-medium text-foreground shadow-sm ring-1 ring-black/5";

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Menu utama" className="flex flex-col gap-1">
      {mainNav.map((item) => {
        const active = isActivePath(pathname, item.href);
        const hasChildren = Boolean(item.children?.length);
        return (
          <div key={item.href} className="flex flex-col gap-1">
            <Link
              href={item.href}
              aria-current={active && !hasChildren ? "page" : undefined}
              aria-expanded={hasChildren ? active : undefined}
              className={cn(
                "flex h-11 items-center gap-fib-2 rounded-lg px-fib-2 text-sm transition-colors",
                active && !hasChildren
                  ? activeCard
                  : active
                    ? "font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              <span className="flex-1">{item.title}</span>
              {hasChildren ? (
                <ChevronDown
                  className={cn("size-4 transition-transform", active && "rotate-180")}
                  aria-hidden
                />
              ) : null}
            </Link>

            {hasChildren && active ? (
              <div className="ml-[1.4rem] flex flex-col gap-1 border-l pl-fib-2">
                {item.children?.map((child) => {
                  const childActive = pathname === child.href;
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      aria-current={childActive ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center rounded-md px-fib-2 text-sm transition-colors",
                        childActive
                          ? activeCard
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {child.title}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
