import Link from "next/link";
import { Bell, PackageMinus } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { warehouses } from "@/config/warehouses";
import { getDummyStock } from "@/features/stock/data/dummy";

// Notifikasi stok di bawah minimum per gudang (Bagian 16), dihitung dari data stok.
export function NotificationsMenu() {
  const alerts = warehouses
    .map((warehouse) => ({
      warehouse,
      count: getDummyStock(warehouse.slug).filter((row) => row.status !== "in_stock").length,
    }))
    .filter((alert) => alert.count > 0);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Notifikasi: ${alerts.length} baru`}
          className="relative flex size-11 items-center justify-center rounded-lg border bg-card shadow-xs transition-colors hover:bg-surface"
        >
          <Bell className="size-5" aria-hidden />
          {alerts.length > 0 ? (
            <span
              className="absolute top-2.5 right-2.5 size-2 rounded-full bg-primary ring-2 ring-card"
              aria-hidden
            />
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="text-sm font-semibold text-foreground">
          Notifikasi
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {alerts.length === 0 ? (
          <p className="px-fib-2 py-fib-3 text-center text-sm text-muted-foreground">
            Belum ada notifikasi.
          </p>
        ) : (
          alerts.map(({ warehouse, count }) => (
            <DropdownMenuItem key={warehouse.slug} asChild>
              <Link
                href={`/stock?warehouse=${warehouse.slug}`}
                className="flex items-start gap-fib-2 py-fib-1"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <PackageMinus className="size-[1.125rem]" aria-hidden />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-medium">
                    {count} barang perlu diisi ulang
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Gudang {warehouse.name}
                  </span>
                </span>
              </Link>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
