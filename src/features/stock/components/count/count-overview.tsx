import { PageHeader } from "@/components/layout/page-header";
import { CountForm } from "@/features/stock/components/count/count-form";
import { formatLongDate } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOutletStock } from "@/server/dto/stock";
import { todayKey } from "@/server/time";

// Cek Stok harian untuk gudang outlet milik admin yang login.
// Penyimpanan ke database dibuat di Milestone 4; sampai saat itu isian hanya ada di layar.
export async function CountOverview() {
  const user = await requirePageUser("outlet_admin");
  const rows = await getOutletStock(db, user, user.warehouseId!, todayKey());
  const items = rows.map((row) => ({
    code: row.code,
    name: row.name,
    category: row.category,
    baseUnit: row.unit,
    expected: Number(row.quantity),
  }));

  return (
    <>
      <PageHeader
        title={`Cek Stok Harian ${user.warehouseName}`}
        description={formatLongDate(new Date())}
      />
      <CountForm items={items} warehouseName={user.warehouseName ?? "outlet"} />
    </>
  );
}
