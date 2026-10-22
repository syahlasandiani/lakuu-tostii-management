import { getCurrentUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  expensesWorkbook,
  profitLossWorkbook,
  purchaseRecapWorkbook,
  toBuffer,
} from "@/server/exports/workbooks";
import { itemTemplateWorkbook } from "@/server/services/item-import";
import { getFinalReport } from "@/server/services/periods";
import { computeProfitLossAll } from "@/server/services/profit-loss";
import { monthFromParam } from "@/server/time";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Ekspor Excel untuk Super Admin: ?type=profit-loss|purchases|expenses&month=YYYY-MM[&warehouse=id].
// Laba rugi bulan yang sudah diakhiri memakai laporan final (potret saat ditutup).
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return new Response("Anda tidak punya akses untuk tindakan ini.", { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const { month } = monthFromParam(params.get("month"));
  const warehouseId = Number(params.get("warehouse")) || undefined;

  let workbook;
  let name;
  if (params.get("type") === "profit-loss") {
    const final = await getFinalReport(db, user, month);
    workbook = profitLossWorkbook(
      final?.report ?? (await computeProfitLossAll(db, user, month)),
      final ? { closedBy: final.closedBy, closedAt: final.closedAt } : null,
    );
    // Nama berkas spesifikasi 6.1.
    name = `laba-rugi-${month}.xlsx`;
  } else if (params.get("type") === "purchases") {
    workbook = await purchaseRecapWorkbook(db, user, { month, warehouseId });
    name = `rekap-pembelian-${month}.xlsx`;
  } else if (params.get("type") === "expenses") {
    workbook = await expensesWorkbook(db, user, month);
    name = `operasional-${month}.xlsx`;
  } else if (params.get("type") === "item-template") {
    workbook = itemTemplateWorkbook();
    name = "templat-impor-barang.xlsx";
  } else {
    return new Response("Jenis ekspor tidak dikenal.", { status: 400 });
  }

  return new Response(new Uint8Array(await toBuffer(workbook)), {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
