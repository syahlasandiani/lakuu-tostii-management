-- Penyesuaian stok tidak lagi ditinjau (tanda kuning). Penyesuaian tetap dicatat sebagai mutasi dan
-- tampil di laporan Pemakaian; kesalahan hitung dibetulkan lewat Koreksi Rekap Stok.

-- DropForeignKey
ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_reviewed_by_id_fkey";

-- DropIndex
DROP INDEX "stock_movements_needs_review_idx";

-- Batasan manual dari migrasi init (tanda kuning hanya untuk penyesuaian).
ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_review_only_adjustment";

-- AlterTable
ALTER TABLE "stock_movements" DROP COLUMN "needs_review",
DROP COLUMN "review_note",
DROP COLUMN "reviewed_at",
DROP COLUMN "reviewed_by_id";
