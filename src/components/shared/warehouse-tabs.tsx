import Link from "next/link";
import { Store, Warehouse as WarehouseIcon } from "lucide-react";

import { pillTabClass } from "@/components/shared/pill-tab";
import type { Warehouse, WarehouseSlug } from "@/config/warehouses";

type WarehouseTabsProps = {
  warehouses: Warehouse[];
  active: WarehouseSlug;
  // Halaman yang sedang dibuka, misalnya "/stock" atau "/finance".
  basePath: string;
};

// Pemilih gudang. Hanya untuk Super Admin; admin outlet langsung ke gudangnya sendiri.
export function WarehouseTabs({ warehouses, active, basePath }: WarehouseTabsProps) {
  return (
    <nav aria-label="Pilih gudang" className="flex w-full gap-fib-1 lg:w-auto">
      {warehouses.map((warehouse) => {
        const isActive = warehouse.slug === active;
        const Icon = warehouse.slug === "central" ? WarehouseIcon : Store;
        return (
          <Link
            key={warehouse.slug}
            href={`${basePath}?warehouse=${warehouse.slug}`}
            aria-current={isActive ? "page" : undefined}
            className={pillTabClass(isActive, "flex-1 lg:flex-none")}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {warehouse.name}
          </Link>
        );
      })}
    </nav>
  );
}
