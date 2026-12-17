-- Hapus harga dan nilai rupiah (keputusan 17 Desember 2026): sistem ini mengelola stok, bukan
-- keuangan. Riwayat harga barang, harga per baris pembelian, dan nominal nota dihapus permanen.
-- Foto nota, tempat beli, dan tanggal kedaluwarsa tetap.

-- Riwayat Aktivitas: entri pengaturan harga dihapus, dan harga di catatan pembelian dibuang.
DELETE FROM "audit_logs" WHERE "table_name" = 'item_prices';

UPDATE "audit_logs" SET "old_values" = jsonb_set("old_values", '{items}',
  (SELECT COALESCE(jsonb_agg(i - 'lineTotal'), '[]'::jsonb) FROM jsonb_array_elements("old_values"->'items') i))
WHERE "table_name" = 'purchases' AND jsonb_typeof("old_values"->'items') = 'array';

UPDATE "audit_logs" SET "new_values" = jsonb_set("new_values", '{items}',
  (SELECT COALESCE(jsonb_agg(i - 'lineTotal'), '[]'::jsonb) FROM jsonb_array_elements("new_values"->'items') i))
WHERE "table_name" = 'purchases' AND jsonb_typeof("new_values"->'items') = 'array';

UPDATE "audit_logs" SET "old_values" = jsonb_set("old_values", '{receipts}',
  (SELECT COALESCE(jsonb_agg(r - 'amount'), '[]'::jsonb) FROM jsonb_array_elements("old_values"->'receipts') r))
WHERE "table_name" = 'purchases' AND jsonb_typeof("old_values"->'receipts') = 'array';

UPDATE "audit_logs" SET "new_values" = jsonb_set("new_values", '{receipts}',
  (SELECT COALESCE(jsonb_agg(r - 'amount'), '[]'::jsonb) FROM jsonb_array_elements("new_values"->'receipts') r))
WHERE "table_name" = 'purchases' AND jsonb_typeof("new_values"->'receipts') = 'array';

-- DropForeignKey
ALTER TABLE "item_prices" DROP CONSTRAINT "item_prices_item_id_fkey";

-- DropTable
DROP TABLE "item_prices";

-- AlterTable (CHECK pada kolom ikut terhapus)
ALTER TABLE "purchase_items" DROP COLUMN "line_total";

-- AlterTable
ALTER TABLE "purchase_receipts" DROP COLUMN "amount";
