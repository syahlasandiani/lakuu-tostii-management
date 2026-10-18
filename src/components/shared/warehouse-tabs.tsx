import Link from "next/link";
import { Store, Warehouse as WarehouseIcon } from "lucide-react";

import { pillTabClass } from "@/components/shared/pill-tab";

export type WarehouseTab = { key: string; name: string; central?: boolean };

type WarehouseTabsProps = {
  warehouses: WarehouseTab[];
  active: string;
  // Halaman yang sedang dibuka, misalnya "/super/stock".
  basePath: string;
  // Parameter lain yang ikut dibawa saat pindah gudang, misalnya tanggal.
  query?: Record<string, string>;
};

// Pemilih gudang. Hanya untuk Super Admin; admin outlet langsung ke gudangnya sendiri.
export function WarehouseTabs({ warehouses, active, basePath, query }: WarehouseTabsProps) {
  return (
    <nav aria-label="Pilih gudang" className="flex w-full flex-wrap gap-fib-1 lg:w-auto">
      {warehouses.map((warehouse) => {
        const isActive = warehouse.key === active;
        const Icon = warehouse.central ? WarehouseIcon : Store;
        return (
          <Link
            key={warehouse.key}
            href={`${basePath}?${new URLSearchParams({ ...query, warehouse: warehouse.key })}`}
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
