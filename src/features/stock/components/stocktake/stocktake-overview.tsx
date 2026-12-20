import Link from "next/link";
import { ChevronRight, Warehouse } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { DayNav } from "@/components/shared/day-nav";
import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { CountCorrection } from "@/features/daily/components/count-correction";
import { StocktakeForm } from "@/features/stock/components/stocktake/stocktake-form";
import type { CountItem } from "@/features/stock/types";
import { formatClock, formatDateKey, formatMonth, formatUnit } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStocktakeSheet } from "@/server/dto/counts";
import { warehousesWithoutOpening } from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { listStocktakes } from "@/server/services/stocktakes";
import { fromDbDate, isValidDateKey, todayKey, type DateKey } from "@/server/time";

// Menu Stok › Opname Pusat (keputusan 3 Desember 2026). Satu tanggal per layar: bila belum ada
// opname, Super Admin mengisi sisa fisik barang yang dihitung; bila sudah, isiannya tampil dan bisa
// dikoreksi dengan alasan. Riwayat opname di bawah untuk melihat kapan terakhir dilakukan.
export async function StocktakeOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/stock/stocktake">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const query = await searchParams;
  const today = todayKey();
  const date = (
    typeof query.date === "string" && isValidDateKey(query.date) && query.date <= today
      ? query.date
      : today
  ) as DateKey;

  const [sheet, history, opening, closed, emptyWarehouses] = await Promise.all([
    getStocktakeSheet(db, user, date),
    listStocktakes(db, user),
    db.countSession.findFirst({
      where: { type: "opening", warehouse: { type: "central" } },
      select: { date: true },
    }),
    isMonthClosed(db, date),
    warehousesWithoutOpening(db),
  ]);
  const items: CountItem[] = sheet.items.map((row) => ({
    itemId: row.itemId,
    code: row.code,
    name: row.name,
    category: row.category,
    baseUnit: formatUnit(row.unit),
    wholeOnly: row.unit === "pcs",
    expected: Number(row.expected),
    submitted: row.physicalQuantity === null ? null : Number(row.physicalQuantity),
  }));
  const session = sheet.session;
  const title = `Opname Pusat · ${formatDateKey(date)}`;

  return (
    <>
      <PageHeader title="Rekap Stok" />
      <SectionTabs section="recap" />
      <PageToolbar end={<DayNav action="/super/stock/stocktake" date={date} />} />

      {!opening || fromDbDate(opening.date) > date ? (
        <SectionCard title={title}>
          <EmptyState plain icon={Warehouse} title="Stok awal Pusat belum tercatat">
            {/* Halaman Stok awal hanya memuat gudang yang belum punya stok awal. */}
            {emptyWarehouses.some((warehouse) => warehouse.id === sheet.warehouseId) ? (
              <Button asChild variant="outline" className="h-11 px-fib-3">
                <Link href={`/super/stock/opening?warehouse=${sheet.warehouseId}`}>
                  Atur stok awal Pusat
                </Link>
              </Button>
            ) : null}
          </EmptyState>
        </SectionCard>
      ) : session ? (
        <>
          {session.note ? (
            <p className="text-sm text-muted-foreground">Catatan opname: {session.note}</p>
          ) : null}
          <CountCorrection
            key={date}
            central
            closedMonth={closed ? formatMonth(date.slice(0, 7)) : null}
            warehouseId={sheet.warehouseId}
            date={date}
            title={title}
            headerAction={
              <div className="flex flex-wrap items-center gap-fib-1">
                <StatusBadge
                  tone="done"
                  label={`Tersimpan · ${formatClock(new Date(session.completedAt))}`}
                />
                <span className="text-sm text-muted-foreground">{session.completedBy}</span>
              </div>
            }
            items={items}
          />
        </>
      ) : (
        <StocktakeForm key={date} date={date} title={title} items={items} />
      )}

      {history.length > 0 ? (
        <SectionCard title="Riwayat opname">
          <ul className="flex flex-col">
            {history.map((row) => (
              <li key={row.id} className="border-b last:border-0">
                <Link
                  href={`/super/stock/stocktake?date=${row.date}`}
                  className="flex items-center justify-between gap-fib-2 py-fib-2"
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">{formatDateKey(row.date)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {row.itemCount} barang dihitung ·{" "}
                      {row.differenceCount === 0
                        ? "semua sesuai"
                        : `${row.differenceCount} berselisih`}{" "}
                      · {row.completedBy}
                      {row.note ? ` · ${row.note}` : ""}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </>
  );
}
