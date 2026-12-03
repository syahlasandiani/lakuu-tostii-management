-- Alur kiriman mengikuti diminta → disetujui → disiapkan → dikirim → diterima (keputusan 3 Desember
-- 2026). Kiriman dari Pusat dimulai "disiapkan" (stok Pusat sudah berkurang, isi masih boleh
-- diubah), lalu Super Admin menekan Kirim ("dikirim", isi terkunci). Kiriman dari pembelian langsung
-- dikirim saat dicatat.

ALTER TABLE "shipments" ADD COLUMN "shipped_at" TIMESTAMPTZ,
ADD COLUMN "shipped_by_id" INTEGER,
ALTER COLUMN "status" SET DEFAULT 'prepared';

ALTER TABLE "shipments" ADD CONSTRAINT "shipments_shipped_by_id_fkey" FOREIGN KEY ("shipped_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Kiriman lama sudah berangkat saat dicatat.
UPDATE shipments SET shipped_at = created_at, shipped_by_id = created_by_id
WHERE status IN ('in_transit', 'received')
   OR (status = 'cancelled' AND shipped_at IS NULL);

-- Waktu berangkat ada bila dan hanya bila barang sudah dikirim (dibatalkan boleh keduanya).
ALTER TABLE shipments ADD CONSTRAINT shipments_shipped_matches_status CHECK (
  (status = 'prepared' AND shipped_at IS NULL AND shipped_by_id IS NULL)
  OR (status IN ('in_transit', 'received') AND shipped_at IS NOT NULL)
  OR status = 'cancelled');

-- Kiriman yang disiapkan juga belum punya data terima.
ALTER TABLE shipments DROP CONSTRAINT shipments_receipt_matches_status;
ALTER TABLE shipments ADD CONSTRAINT shipments_receipt_matches_status CHECK (
  (status IN ('prepared', 'in_transit', 'cancelled') AND received_at IS NULL
    AND received_by_id IS NULL AND receipt_note IS NULL)
  OR (status = 'received' AND received_at IS NOT NULL));
