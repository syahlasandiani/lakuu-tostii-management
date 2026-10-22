import Link from "next/link";
import { Info, PackagePlus, Truck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { pillTabClass } from "@/components/shared/pill-tab";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { Button } from "@/components/ui/button";
import { StockComparison } from "@/features/stock/components/stock-comparison";
import { StockSummary } from "@/features/stock/components/stock-summary";
import { StockTable } from "@/features/stock/components/stock-table";
import { toStockRows } from "@/features/stock/lib/rows";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStockComparison, getSuperStock } from "@/server/dto/stock";
import { warehousesWithoutHistory } from "@/server/services/counts";
import { todayKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Tab Stok untuk Super Admin (spesifikasi 5.3): stok per lokasi beserta nilai rupiahnya.
export async function SuperStockOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const { warehouse, q, view, status } = await searchParams;
  const compare = view === "compare";
  // Kata kunci dari pencarian di bilah atas.
  const initialQuery = typeof q === "string" ? q : "";
  // ?status=restock dari Dashboard: langsung tampilkan barang menipis dan habis.
  const initialStatus = status === "restock" ? "restock" : "all";
  const today = todayKey();

  const warehouses = await db.warehouse.findMany({ orderBy: [{ type: "asc" }, { id: "asc" }] });
  const active = warehouses.find((item) => String(item.id) === warehouse) ?? warehouses[0];
  const [stocks, withoutHistory] = await Promise.all([
    Promise.all(warehouses.map((item) => getSuperStock(db, user, item.id, today))),
    warehousesWithoutHistory(db),
  ]);
  const rows = toStockRows(stocks[warehouses.indexOf(active)]);
  // Jumlah barang menipis (di bawah stok minimum) di setiap lokasi, untuk lencana pilihan lokasi.
  const lowCounts = Object.fromEntries(
    warehouses.map((item, index) => [
      String(item.id),
      toStockRows(stocks[index]).filter((row) => row.quantity < row.minStock).length,
    ]),
  );
  const activeWithoutHistory = withoutHistory.some((item) => item.id === active.id);

  return (
    <>
      <PageHeader
        title="Stok"
        description="Pilih lokasi untuk melihat stok barang di sana. Stok berubah otomatis dari pembelian, pengiriman, dan rekap stok karyawan."
      >
        {/* Hanya muncul selama masih ada gudang tanpa riwayat stok (persiapan go-live). */}
        {withoutHistory.length > 0 ? (
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href={`/super/stock/opening?warehouse=${withoutHistory[0].id}`}>
              <PackagePlus aria-hidden />
              Atur stok awal
            </Link>
          </Button>
        ) : null}
        <Button asChild className="h-11 px-fib-2">
          <Link href="/super/stock/shipments/new">
            <Truck aria-hidden />
            Kirim barang
          </Link>
        </Button>
      </PageHeader>
      <WarehouseTabs
        warehouses={warehouses.map((item) => ({
          key: String(item.id),
          name: item.name,
          central: item.type === "central",
        }))}
        active={String(active.id)}
        basePath="/super/stock"
        query={compare ? { view: "compare" } : undefined}
        badges={lowCounts}
      />
      {activeWithoutHistory ? (
        <p className="flex items-start gap-fib-1 rounded-lg bg-primary-soft p-fib-2 text-sm text-primary">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {active.name} belum punya stok awal. Klik Atur stok awal lalu isi jumlah setiap barang,
          supaya stok mulai tercatat.
        </p>
      ) : null}
      <nav aria-label="Tampilan stok" className="flex flex-wrap gap-fib-1">
        <Link
          href={`/super/stock?warehouse=${active.id}`}
          aria-current={compare ? undefined : "page"}
          className={pillTabClass(!compare)}
        >
          Stok sekarang
        </Link>
        <Link
          href={`/super/stock?warehouse=${active.id}&view=compare`}
          aria-current={compare ? "page" : undefined}
          className={pillTabClass(compare)}
        >
          Bandingkan 3 hari terakhir
        </Link>
      </nav>
      {compare ? (
        <StockComparison {...await getStockComparison(db, user, active.id, today)} />
      ) : (
        <>
          <StockSummary rows={rows} showValue />
          {/* key: pencarian, filter, dan halaman kembali ke awal saat gudang atau kata kunci diganti */}
          <StockTable
            key={`${active.id}:${initialQuery}:${initialStatus}`}
            rows={rows}
            initialQuery={initialQuery}
            initialStatus={initialStatus}
            warehouseName={active.name}
            showValue
          />
        </>
      )}
    </>
  );
}

export function StockOverviewSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-56 rounded-lg bg-black/5" />
      <div className="h-32 rounded-xl bg-black/5" />
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
