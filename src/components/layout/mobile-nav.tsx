"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";

import { SidebarNavList } from "@/components/layout/sidebar-nav";
import { outletMobileNav, superMobileNav } from "@/config/navigation";
import { activeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const tabClass = (active: boolean) =>
  cn(
    "flex w-full flex-col items-center gap-1 py-fib-1 text-xs transition-colors",
    active ? "font-medium text-primary" : "text-muted-foreground hover:text-foreground",
  );

function TabIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-8 w-[3.4375rem] items-center justify-center rounded-full transition-colors",
        active && "bg-primary-soft",
      )}
    >
      {children}
    </span>
  );
}

// Navigasi bawah untuk HP.
export function MobileNav({ area }: { area: "super" | "outlet" }) {
  return <MobileNavList area={area} pathname={usePathname()} />;
}

// Versi tanpa sorotan menu aktif, ditampilkan sesaat sebelum alamat halaman terbaca.
// Super Admin punya banyak menu: tiga yang paling sering dipakai, lalu "Menu" berisi semuanya.
export function MobileNavList({
  area,
  pathname,
}: {
  area: "super" | "outlet";
  pathname: string | null;
}) {
  const [open, setOpen] = useState(false);
  const items = area === "super" ? superMobileNav : outletMobileNav;
  const current = activeHref(
    pathname,
    items.map((item) => item.href),
  );
  // Halaman lain (bukan salah satu tab) membuat tab Menu tampak aktif.
  const menuActive = area === "super" && pathname !== null && current === null;

  return (
    <nav
      aria-label="Navigasi bawah"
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
                className={tabClass(active)}
              >
                <TabIcon active={active}>
                  <item.icon className="size-5" aria-hidden />
                </TabIcon>
                {item.shortTitle}
              </Link>
            </li>
          );
        })}
        {area === "super" ? (
          <li>
            <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
              <DialogPrimitive.Trigger className={tabClass(menuActive)}>
                <TabIcon active={menuActive}>
                  <Menu className="size-5" aria-hidden />
                </TabIcon>
                Menu
              </DialogPrimitive.Trigger>
              <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/20 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
                <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85svh] flex-col gap-fib-2 rounded-t-2xl bg-canvas px-fib-2 pt-fib-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-xl outline-none data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom">
                  <div className="flex items-center justify-between">
                    <DialogPrimitive.Title className="text-lg font-semibold">
                      Menu
                    </DialogPrimitive.Title>
                    <DialogPrimitive.Close
                      className="flex size-11 items-center justify-center rounded-lg hover:bg-surface"
                      aria-label="Tutup menu"
                    >
                      <X className="size-5" aria-hidden />
                    </DialogPrimitive.Close>
                  </div>
                  <DialogPrimitive.Description className="sr-only">
                    Semua menu Super Admin
                  </DialogPrimitive.Description>
                  <div className="overflow-y-auto pb-fib-1">
                    <SidebarNavList
                      area="super"
                      pathname={pathname}
                      onNavigate={() => setOpen(false)}
                    />
                  </div>
                </DialogPrimitive.Content>
              </DialogPrimitive.Portal>
            </DialogPrimitive.Root>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
