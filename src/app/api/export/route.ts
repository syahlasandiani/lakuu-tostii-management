import { getCurrentUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  purchaseRecapWorkbook,
  stockCardWorkbook,
  stockWorkbook,
  toBuffer,
} from "@/server/exports/workbooks";
import { monthFromParam, todayKey } from "@/server/time";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Ekspor Excel untuk Super Admin: ?type=purchases&month=YYYY-MM[&warehouse=id] (rekap pembelian),
// ?type=usage&warehouse=id&month=YYYY-MM[&item=id] (pemakaian berbentuk kartu stok),
// ?type=stock&warehouse=id (stok saat ini).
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
  if (params.get("type") === "purchases") {
    workbook = await purchaseRecapWorkbook(db, user, { month, warehouseId });
    name = `rekap-pembelian-${month}.xlsx`;
  } else if (params.get("type") === "usage" && warehouseId) {
    const itemId = Number(params.get("item")) || undefined;
    workbook = await stockCardWorkbook(db, user, { month, warehouseId, itemId });
    name = `pemakaian-${month}.xlsx`;
  } else if (params.get("type") === "stock" && warehouseId) {
    workbook = await stockWorkbook(db, user, { warehouseId });
    name = `stok-${todayKey()}.xlsx`;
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
