-- Harga dan tempat beli per baris pembelian (Tahap 2 #7, 5 Desember 2026). Harga ditulis sebagai
-- total baris sesuai nota, dalam rupiah bulat; harga per satuan dihitung saat dibaca. Tempat beli
-- teks bebas karena pemasok tidak tetap. Baris pembelian lama dibiarkan tanpa harga.

-- AlterTable
ALTER TABLE "purchase_items" ADD COLUMN     "line_total" DECIMAL(16,0),
ADD COLUMN     "store" TEXT;

-- CreateIndex
CREATE INDEX "purchase_items_item_id_idx" ON "purchase_items"("item_id");

ALTER TABLE purchase_items ADD CONSTRAINT purchase_items_line_total_positive CHECK (
  line_total IS NULL OR line_total > 0);
-- Tempat beli: kosong atau 1–80 karakter tanpa spasi di awal dan akhir.
ALTER TABLE purchase_items ADD CONSTRAINT purchase_items_store_trimmed CHECK (
  store IS NULL OR (store = btrim(store) AND char_length(store) BETWEEN 1 AND 80));
