import { PageHeader } from "@/components/layout/page-header";
import { CountForm } from "@/features/stock/components/count/count-form";
import { formatDateKey, formatUnit } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getCountSheet } from "@/server/dto/counts";
import { allowedCountDates } from "@/server/services/counts";

// Cek Stok harian untuk gudang outlet milik admin yang login: hari ini, atau kemarin bila belum dikirim.
export async function CountOverview({ date: requested }: { date: string | undefined }) {
  const user = await requirePageUser("outlet_admin");
  const [today] = allowedCountDates();
  const date = requested && allowedCountDates().includes(requested) ? requested : today;
  const sheet = await getCountSheet(db, user, date);
  const items = sheet.items.map((row) => ({
    itemId: row.itemId,
    code: row.code,
    name: row.name,
    category: row.category,
    baseUnit: formatUnit(row.unit),
    wholeOnly: row.unit === "pcs",
    expected: Number(row.expected),
    submitted: row.physicalQuantity === null ? null : Number(row.physicalQuantity),
  }));

  return (
    <>
      <PageHeader title="Cek Stok" description={`${user.warehouseName} · ${formatDateKey(date)}`} />
      <CountForm
        key={date}
        date={date}
        today={today}
        late={sheet.late}
        session={sheet.session}
        days={sheet.days}
        items={items}
        warehouseName={user.warehouseName ?? "outlet"}
      />
    </>
  );
}
