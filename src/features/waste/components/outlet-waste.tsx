import { PageHeader } from "@/components/layout/page-header";
import { WasteForm } from "@/features/waste/components/waste-form";
import { WasteList } from "@/features/waste/components/waste-list";
import { formatDateKey } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { allowedCountDates } from "@/server/services/counts";
import { getWasteFormOptions, listWaste } from "@/server/services/waste-queries";
import { fromDbDate, previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Menu Waste admin outlet: catat barang terbuang per kejadian untuk hari ini atau kemarin, selama
// rekap stok tanggal itu belum dikirim, dan lihat catatan 14 hari terakhir tanpa harga.
export async function OutletWaste() {
  const user = await requirePageUser("outlet_admin");
  const [today, yesterday] = allowedCountDates();
  let from: DateKey = today;
  for (let day = 0; day < 13; day++) from = previousDateKey(from);
  const [locations, rows, sent] = await Promise.all([
    getWasteFormOptions(db, user, today),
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

  return (
    <>
      <PageHeader title="Waste" />
      {dates.length > 0 ? (
        <WasteForm locations={locations} dates={dates} today={today} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Rekap stok hari ini dan kemarin sudah dikirim, jadi waste tidak bisa dicatat dari outlet.
          Hubungi Super Admin bila ada yang terlewat.
        </p>
      )}
      <WasteList
        title="Waste 14 hari terakhir"
        rows={rows}
        canCancel={(row) => open.includes(row.date)}
      />
    </>
  );
}
