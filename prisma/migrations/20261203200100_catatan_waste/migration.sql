-- Catatan waste per kejadian (keputusan 3 Desember 2026): barang terbuang di outlet atau Gudang
-- Pusat dengan kategori. Satu catatan = satu mutasi keluar jenis waste, jadi rekap stok malam tidak
-- menghitungnya sebagai pemakaian. Catatan tidak dihapus; salah catat dibatalkan dengan alasan.

-- CreateEnum
CREATE TYPE "WasteReason" AS ENUM ('expired', 'damaged', 'spilled', 'production_error', 'tester', 'staff_meal');
-- AlterTable
ALTER TABLE "stock_movements" ADD COLUMN     "waste_record_id" INTEGER;
-- CreateTable
CREATE TABLE "waste_records" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "reason" "WasteReason" NOT NULL,
    "note" TEXT,
    "created_by_id" INTEGER NOT NULL,
    "cancelled_by_id" INTEGER,
    "cancelled_at" TIMESTAMPTZ,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "waste_records_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "waste_records_warehouse_id_date_idx" ON "waste_records"("warehouse_id", "date");
-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_waste_record_id_fkey" FOREIGN KEY ("waste_record_id") REFERENCES "waste_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "waste_records" ADD CONSTRAINT "waste_records_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "waste_records" ADD CONSTRAINT "waste_records_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "waste_records" ADD CONSTRAINT "waste_records_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "waste_records" ADD CONSTRAINT "waste_records_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE waste_records ADD CONSTRAINT waste_records_quantity_positive CHECK (quantity > 0);
-- Data pembatalan lengkap atau kosong sama sekali; alasan minimal 3 karakter.
ALTER TABLE waste_records ADD CONSTRAINT waste_records_cancel_complete CHECK (
  (cancelled_at IS NULL AND cancelled_by_id IS NULL AND cancel_reason IS NULL)
  OR (cancelled_at IS NOT NULL AND length(trim(cancel_reason)) >= 3));

-- Mutasi stok: tepat satu kolom asal (sekarang termasuk catatan waste), waste selalu keluar.
ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_one_source;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_one_source CHECK (
  num_nonnulls(purchase_item_id, shipment_item_id, stock_count_id, waste_record_id) = 1);

ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_sign_matches_type;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_sign_matches_type CHECK (
  (type IN ('purchase', 'shipment_in', 'opening_stock') AND quantity > 0)
  OR (type IN ('shipment_out', 'usage', 'waste') AND quantity < 0)
  OR (type = 'adjustment' AND quantity <> 0));

ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_source_matches_type;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_source_matches_type CHECK (
  (type = 'purchase' AND purchase_item_id IS NOT NULL)
  OR (type IN ('shipment_out', 'shipment_in') AND shipment_item_id IS NOT NULL)
  OR (type IN ('usage', 'opening_stock', 'adjustment') AND stock_count_id IS NOT NULL)
  OR (type = 'waste' AND waste_record_id IS NOT NULL));

CREATE INDEX stock_movements_waste_record_id_idx ON stock_movements (waste_record_id)
  WHERE waste_record_id IS NOT NULL;
