import Link from "next/link";
import { Store, Warehouse as WarehouseIcon } from "lucide-react";

import { Brand } from "@/components/layout/brand";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { warehouses } from "@/config/warehouses";

const groupLabel = "px-fib-2 text-xs tracking-wide text-muted-foreground uppercase";

// Sidebar untuk laptop. Di HP digantikan MobileNav.
export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-svh w-[17rem] shrink-0 flex-col gap-fib-4 border-r px-fib-3 py-fib-3 lg:flex">
      <Brand />
      <div className="flex flex-1 flex-col gap-fib-4 overflow-y-auto">
        <div className="flex flex-col gap-fib-2">
          <p className={groupLabel}>Menu utama</p>
          <SidebarNav />
        </div>
        {/* Jalan pintas ke stok tiap gudang. Hanya untuk Super Admin. */}
        <div className="flex flex-col gap-fib-2">
          <p className={groupLabel}>Gudang</p>
          <nav aria-label="Stok per gudang" className="flex flex-col gap-1">
            {warehouses.map((warehouse) => {
              const Icon = warehouse.slug === "central" ? WarehouseIcon : Store;
              return (
                <Link
                  key={warehouse.slug}
                  href={`/stock?warehouse=${warehouse.slug}`}
                  className="flex h-11 items-center gap-fib-2 rounded-lg px-fib-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {warehouse.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      <UserMenu variant="sidebar" />
    </aside>
  );
}
