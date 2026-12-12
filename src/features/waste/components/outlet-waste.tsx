import { Lock } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { SectionTabs } from "@/components/shared/section-tabs";
import { WasteForm } from "@/features/waste/components/waste-form";
import { WasteList } from "@/features/waste/components/waste-list";
import { formatDateKey } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { allowedCountDates } from "@/server/services/counts";
import { getWasteFormOptions, getWasteStock, listWaste } from "@/server/services/waste-queries";
import { fromDbDate, previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Tab Barang Terbuang di Rekap Stok admin outlet: catat barang terbuang per kejadian untuk hari ini atau kemarin, selama
// rekap stok tanggal itu belum dikirim, dan lihat catatan 14 hari terakhir tanpa harga.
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
      <PageHeader title="Rekap Stok" />
      <SectionTabs section="outletRecap" />
      {dates.length > 0 ? (
        <WasteForm locations={locations} dates={dates} today={today} initialStock={initialStock} />
      ) : (
        // Kedua tanggal terkunci: kartu yang sama dengan form, berisi keadaan terkunci yang ringkas.
        <SectionCard title="Catat barang terbuang">
          <EmptyState
            plain
            icon={Lock}
            title="Rekap stok hari ini dan kemarin sudah dikirim"
            description="Hubungi Super Admin bila ada yang terlewat."
          />
        </SectionCard>
      )}
      <WasteList
        title="Barang terbuang 14 hari terakhir"
        rows={rows}
        canCancel={(row) => open.includes(row.date)}
      />
    </>
  );
}
