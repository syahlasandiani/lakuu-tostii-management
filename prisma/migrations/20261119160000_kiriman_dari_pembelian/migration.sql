-- AlterTable
ALTER TABLE "shipment_items" ADD COLUMN     "purchase_item_id" INTEGER;

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "purchase_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "shipment_items_purchase_item_id_key" ON "shipment_items"("purchase_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_purchase_id_to_warehouse_id_key" ON "shipments"("purchase_id", "to_warehouse_id");

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_purchase_item_id_fkey" FOREIGN KEY ("purchase_item_id") REFERENCES "purchase_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Pembelian lama ke outlet sudah langsung menambah stok outlet (mutasi pembelian), jadi tidak
-- dibuatkan kiriman.
