import Link from "next/link";
import { Store, Warehouse as WarehouseIcon } from "lucide-react";

import { pillTabClass } from "@/components/shared/pill-tab";
import { cn } from "@/lib/utils";

export type WarehouseTab = { key: string; name: string; central?: boolean };

type WarehouseTabsProps = {
  warehouses: WarehouseTab[];
  active: string;
  // Halaman yang sedang dibuka, misalnya "/super/stock".
  basePath: string;
  // Parameter lain yang ikut dibawa saat pindah gudang, misalnya tanggal.
  query?: Record<string, string>;
  // Gudang ditulis di alamat ("/super/stock/correction/3"), bukan sebagai parameter ?warehouse=.
  asPath?: boolean;
  // Jumlah kecil di samping nama gudang, misalnya barang menipis.
  badges?: Record<string, number>;
};

// Pemilih gudang. Hanya untuk Super Admin; admin outlet langsung ke gudangnya sendiri.
export function WarehouseTabs({
  warehouses,
  active,
  basePath,
  query,
  asPath,
  badges,
}: WarehouseTabsProps) {
  return (
    <nav aria-label="Pilih gudang" className="flex w-full flex-wrap gap-fib-1 lg:w-auto">
      {warehouses.map((warehouse) => {
        const isActive = warehouse.key === active;
        const Icon = warehouse.central ? WarehouseIcon : Store;
        const badge = badges?.[warehouse.key] ?? 0;
        return (
          <Link
            key={warehouse.key}
            href={
              asPath
                ? `${basePath}/${warehouse.key}?${new URLSearchParams(query)}`
                : `${basePath}?${new URLSearchParams({ ...query, warehouse: warehouse.key })}`
            }
            aria-current={isActive ? "page" : undefined}
            className={pillTabClass(isActive, "flex-1 lg:flex-none")}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {warehouse.name}
            {badge > 0 ? (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs",
                  isActive ? "bg-primary-foreground text-primary" : "bg-amber-100 text-amber-800",
                )}
                aria-label={`${badge} barang menipis`}
              >
                {badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
