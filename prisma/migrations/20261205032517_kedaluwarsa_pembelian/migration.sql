-- Tanggal kedaluwarsa opsional per baris pembelian (Tahap 2 #10, 5 Desember 2026). Tidak ada
-- pelacakan batch: sisa stok tiap pembelian diperkirakan dengan FIFO saat dibaca. Tanggal tidak
-- boleh sebelum tanggal belanja (diperiksa di layanan pembelian).

-- AlterTable
ALTER TABLE "purchase_items" ADD COLUMN     "expires_on" DATE;

CREATE INDEX purchase_items_expires_on_idx ON purchase_items (expires_on) WHERE expires_on IS NOT NULL;
