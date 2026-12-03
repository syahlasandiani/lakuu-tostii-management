-- CreateEnum
CREATE TYPE "StockRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "warehouse_id" INTEGER;

-- CreateTable
CREATE TABLE "stock_requests" (
    "id" SERIAL NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "requested_by_id" INTEGER NOT NULL,
    "note" TEXT,
    "status" "StockRequestStatus" NOT NULL DEFAULT 'pending',
    "decided_by_id" INTEGER,
    "decided_at" TIMESTAMPTZ,
    "decision_note" TEXT,
    "shipment_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_request_items" (
    "id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,

    CONSTRAINT "stock_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stock_requests_shipment_id_key" ON "stock_requests"("shipment_id");

-- CreateIndex
CREATE INDEX "stock_requests_status_idx" ON "stock_requests"("status");

-- CreateIndex
CREATE INDEX "stock_requests_warehouse_id_created_at_idx" ON "stock_requests"("warehouse_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "stock_request_items_request_id_item_id_key" ON "stock_request_items"("request_id", "item_id");

-- CreateIndex
CREATE INDEX "audit_logs_warehouse_id_changed_at_idx" ON "audit_logs"("warehouse_id", "changed_at");

-- AddForeignKey
ALTER TABLE "stock_requests" ADD CONSTRAINT "stock_requests_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_requests" ADD CONSTRAINT "stock_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_requests" ADD CONSTRAINT "stock_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_requests" ADD CONSTRAINT "stock_requests_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_request_items" ADD CONSTRAINT "stock_request_items_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "stock_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_request_items" ADD CONSTRAINT "stock_request_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Batasan permintaan stok. Jumlah selalu lebih dari 0. Permintaan disetujui selalu punya
-- kiriman, dan hanya permintaan disetujui yang punya kiriman. Keputusan Super Admin (setuju atau
-- tolak) selalu lengkap dengan siapa dan kapan; penolakan wajib beralasan.
ALTER TABLE stock_request_items ADD CONSTRAINT stock_request_items_quantity_positive CHECK (quantity > 0);
ALTER TABLE stock_requests ADD CONSTRAINT stock_requests_shipment_matches_status CHECK (
  (status = 'approved') = (shipment_id IS NOT NULL));
ALTER TABLE stock_requests ADD CONSTRAINT stock_requests_decision_complete CHECK (
  (status IN ('approved', 'rejected')) = (decided_by_id IS NOT NULL AND decided_at IS NOT NULL));
ALTER TABLE stock_requests ADD CONSTRAINT stock_requests_rejection_reason CHECK (
  (status = 'rejected') = (decision_note IS NOT NULL));

-- Permintaan stok hanya dari gudang outlet, tidak dari Gudang Pusat.
CREATE TRIGGER stock_requests_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id ON stock_requests
  FOR EACH ROW EXECUTE FUNCTION assert_outlet_warehouse();

-- Log lama diberi outlet yang bersangkutan supaya tampil di Riwayat Aktivitas admin outlet.
UPDATE audit_logs SET warehouse_id = COALESCE(new_values->>'warehouse_id', old_values->>'warehouse_id')::int
  WHERE table_name = 'count_sessions';
UPDATE audit_logs SET warehouse_id = split_part(record_id, ':', 1)::int
  WHERE table_name = 'stock_counts';
UPDATE audit_logs a SET warehouse_id = COALESCE(
    (a.new_values->>'to_warehouse_id')::int,
    (a.old_values->>'to_warehouse_id')::int,
    (SELECT s.to_warehouse_id FROM shipments s WHERE s.id = a.record_id::int))
  WHERE a.table_name = 'shipments';
