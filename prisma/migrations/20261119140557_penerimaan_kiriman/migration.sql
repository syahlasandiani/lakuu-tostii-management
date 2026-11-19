-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('in_transit', 'received');

-- CreateEnum
CREATE TYPE "ShortfallAction" AS ENUM ('returned', 'lost');

-- AlterTable
ALTER TABLE "shipment_items" ADD COLUMN     "received_quantity" DECIMAL(14,3),
ADD COLUMN     "resolved_at" TIMESTAMPTZ,
ADD COLUMN     "resolved_by_id" INTEGER,
ADD COLUMN     "shortfall_action" "ShortfallAction",
ADD COLUMN     "shortfall_note" TEXT;

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "receipt_note" TEXT,
ADD COLUMN     "received_at" TIMESTAMPTZ,
ADD COLUMN     "received_by_id" INTEGER,
ADD COLUMN     "status" "ShipmentStatus" NOT NULL DEFAULT 'in_transit';

-- CreateIndex
CREATE INDEX "shipments_status_idx" ON "shipments"("status");

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ───────────── Bagian manual ─────────────

-- Kiriman lama sudah langsung menambah stok outlet (mutasi masuk sudah ada), jadi dianggap
-- sudah diterima dengan jumlah sama. Penerimanya tidak diketahui.
UPDATE shipments SET status = 'received', received_at = created_at;
UPDATE shipment_items SET received_quantity = quantity;

-- Kiriman diterima selalu punya waktu terima; kiriman yang masih diantar belum punya data terima.
ALTER TABLE shipments ADD CONSTRAINT shipments_receipt_matches_status CHECK (
  (status = 'in_transit' AND received_at IS NULL AND received_by_id IS NULL AND receipt_note IS NULL)
  OR (status = 'received' AND received_at IS NOT NULL));

-- Jumlah diterima antara 0 dan jumlah dikirim. Keputusan selisih hanya untuk barang yang kurang,
-- dan selalu lengkap dengan siapa dan kapan.
ALTER TABLE shipment_items ADD CONSTRAINT shipment_items_received_within_sent CHECK (
  received_quantity IS NULL OR (received_quantity >= 0 AND received_quantity <= quantity));
ALTER TABLE shipment_items ADD CONSTRAINT shipment_items_shortfall_valid CHECK (
  (shortfall_action IS NULL AND resolved_at IS NULL AND resolved_by_id IS NULL AND shortfall_note IS NULL)
  OR (shortfall_action IS NOT NULL AND resolved_at IS NOT NULL
      AND received_quantity IS NOT NULL AND received_quantity < quantity));
