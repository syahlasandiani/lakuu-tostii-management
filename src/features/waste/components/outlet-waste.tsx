import { Lock } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { CardCount } from "@/components/shared/card-count";
import { SectionTabs } from "@/components/shared/section-tabs";
import { WasteDialogButton } from "@/features/waste/components/waste-form";
import { WasteList } from "@/features/waste/components/waste-list";
import { formatDateKey } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { allowedCountDates } from "@/server/services/counts";
import { getWasteFormOptions, getWasteStock, listWaste } from "@/server/services/waste-queries";
import { fromDbDate, previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Tab Barang Terbuang di Rekap Stok admin outlet: catat barang terbuang per kejadian untuk hari ini atau kemarin, selama
// rekap stok tanggal itu belum dikirim, dan lihat catatan 14 hari terakhir.
export async function OutletWaste() {
  const user = await requirePageUser("outlet_admin");
  const [today, yesterday] = allowedCountDates();
  let from: DateKey = today;
  for (let day = 0; day < 13; day++) from = previousDateKey(from);
  const [locations, rows, sent] = await Promise.all([
    getWasteFormOptions(db, user),
    listWaste(db, user, { from, to: today }),
    db.countSession.findMany({
      where: {
        warehouseId: user.warehouseId!,
        type: "daily",
        status: "completed",
        date: { in: [today, yesterday].map(toDbDate) },
      },
      select: { date: true },
    }),
  ]);
  // Tanggal yang rekapnya sudah dikirim terkunci untuk outlet.
  const locked = new Set(sent.map((row) => fromDbDate(row.date)));
  const open = [today, yesterday].filter((date) => !locked.has(date));
  const dates = open.map((date) => ({
    value: date,
    label: `${date === today ? "Hari ini" : "Kemarin"}, ${formatDateKey(date)}`,
  }));
  const initialStock =
    open.length > 0 ? await getWasteStock(db, user, user.warehouseId!, open[0]) : {};

  return (
    <>
      <PageHeader title="Rekap Stok">
        <WasteDialogButton
          locations={locations}
          dates={dates}
          today={today}
          initialStock={initialStock}
          disabled={dates.length === 0}
        />
      </PageHeader>
      <SectionTabs section="outletRecap" />
      {dates.length === 0 ? (
        // Kedua tanggal terkunci: tombol di atas tidak bisa ditekan, alasannya di sini.
        <p className="flex items-center gap-fib-1 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" aria-hidden />
          Rekap stok hari ini dan kemarin sudah dikirim. Hubungi Super Admin bila ada yang terlewat.
        </p>
      ) : null}
      <WasteList
        title="Barang terbuang 14 hari terakhir"
        action={
          <CardCount
            items={[
              { value: rows.filter((row) => row.cancellation === null).length, label: "kejadian" },
            ]}
          />
        }
        rows={rows}
        canCancel={(row) => open.includes(row.date)}
      />
    </>
  );
}
