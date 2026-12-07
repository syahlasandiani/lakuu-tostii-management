import Link from "next/link";
import { Truck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { TodayPill } from "@/components/shared/today-pill";
import { CountForm } from "@/features/stock/components/count/count-form";
import { DAILY_DEADLINE } from "@/lib/count-status";
import { formatUnit } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getCountSheet } from "@/server/dto/counts";
import { allowedCountDates, pendingShipmentsUntil } from "@/server/services/counts";
import { clockKey } from "@/server/time";

// Rekap stok harian untuk gudang outlet milik admin yang login: hari ini, atau kemarin bila belum dikirim.
export async function CountOverview({ date: requested }: { date: string | undefined }) {
  const user = await requirePageUser("outlet_admin");
  const [today] = allowedCountDates();
  const date = requested && allowedCountDates().includes(requested) ? requested : today;
  const [sheet, pendingShipments] = await Promise.all([
    getCountSheet(db, user, date),
    pendingShipmentsUntil(db, user.warehouseId!, date),
  ]);
  const items = sheet.items.map((row) => ({
    itemId: row.itemId,
    code: row.code,
    name: row.name,
    category: row.category,
    baseUnit: formatUnit(row.unit),
    wholeOnly: row.unit === "pcs",
    expected: Number(row.expected),
    submitted: row.physicalQuantity === null ? null : Number(row.physicalQuantity),
    typicalUsage: row.typicalUsage === null ? null : Number(row.typicalUsage),
  }));

  return (
    <>
      {/* Judul sama dengan nama menu; tanggal rekap di kanan seperti di Dashboard, supaya judul dan
          tab sejajar dengan halaman lain. */}
      <PageHeader title="Rekap Stok">
        <TodayPill date={new Date(`${date}T12:00:00+07:00`)} />
      </PageHeader>
      <SectionTabs section="outletRecap" />
      {pendingShipments > 0 && !sheet.session ? (
        <div
          role="status"
          className="flex items-start gap-fib-1 rounded-lg bg-warning-soft p-fib-2 text-sm text-warning"
        >
          <Truck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <Link href="/outlet/shipments" className="font-medium underline underline-offset-2">
              {pendingShipments} kiriman belum diterima
            </Link>
            . Terima dulu sebelum mengirim rekap.
          </p>
        </div>
      ) : null}
      <CountForm
        key={date}
        date={date}
        today={today}
        late={sheet.late}
        pastDeadline={clockKey(new Date()) >= DAILY_DEADLINE}
        session={sheet.session}
        days={sheet.days}
        items={items}
        warehouseName={user.warehouseName ?? "outlet"}
      />
    </>
  );
}
