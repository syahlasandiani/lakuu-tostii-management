-- Kiriman yang dibatalkan tidak lagi dihapus (keputusan 3 Desember 2026): statusnya menjadi
-- dibatalkan beserta siapa, kapan, dan alasannya. Surat jalan tetap ada, jadi nomornya tidak loncat.
-- Mutasi stoknya tetap dihapus oleh aplikasi, sehingga stok Pusat kembali seperti sebelum dikirim.

ALTER TABLE "shipments" ADD COLUMN "cancel_reason" TEXT,
ADD COLUMN "cancelled_at" TIMESTAMPTZ,
ADD COLUMN "cancelled_by_id" INTEGER;

ALTER TABLE "shipments" ADD CONSTRAINT "shipments_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data pembatalan lengkap bila dan hanya bila status dibatalkan. Alasan minimal 3 karakter.
ALTER TABLE shipments ADD CONSTRAINT shipments_cancel_matches_status CHECK (
  (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by_id IS NULL AND cancel_reason IS NULL)
  OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND length(trim(cancel_reason)) >= 3));

-- Kiriman yang dibatalkan tidak pernah diterima.
ALTER TABLE shipments DROP CONSTRAINT shipments_receipt_matches_status;
ALTER TABLE shipments ADD CONSTRAINT shipments_receipt_matches_status CHECK (
  (status IN ('in_transit', 'cancelled') AND received_at IS NULL AND received_by_id IS NULL
    AND receipt_note IS NULL)
  OR (status = 'received' AND received_at IS NOT NULL));

-- Satu kiriman per outlet per pembelian, kecuali yang sudah dibatalkan: outlet yang dihapus dari
-- pembelian lalu ditambahkan lagi mendapat kiriman baru.
DROP INDEX "shipments_purchase_id_to_warehouse_id_key";
CREATE UNIQUE INDEX shipments_active_purchase_outlet ON shipments (purchase_id, to_warehouse_id)
  WHERE status <> 'cancelled';
