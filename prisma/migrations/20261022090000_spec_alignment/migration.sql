-- Penyesuaian dengan Spesifikasi Sistem 21 Okt 2026 (versi final).

-- 3.7: keluar Pusat dan masuk outlet pada tanggal yang sama; pengiriman yang dibatalkan dihapus
-- (mutasinya sudah terhapus saat dibatalkan, isinya tetap di log).
UPDATE stock_movements m
SET date = s.date
FROM shipment_items si
JOIN shipments s ON s.id = si.shipment_id
WHERE m.shipment_item_id = si.id AND m.type = 'shipment_in' AND m.date <> s.date;

DELETE FROM shipments WHERE cancelled_at IS NOT NULL;

ALTER TABLE shipments DROP CONSTRAINT shipments_effective_not_before_date;
DROP INDEX "shipments_to_warehouse_id_effective_date_idx";
ALTER TABLE shipments DROP COLUMN effective_date, DROP COLUMN cancelled_at;
CREATE INDEX "shipments_to_warehouse_id_date_idx" ON "shipments"("to_warehouse_id", "date");

-- 3.18 dan 4.4 (log_aksi_valid): aksi log hanya buat, ubah, hapus.
DELETE FROM audit_logs WHERE action = 'login';
UPDATE audit_logs SET action = 'delete' WHERE action = 'cancel' AND table_name = 'shipments';
UPDATE audit_logs SET action = 'update' WHERE action IN ('cancel', 'approve', 'reject');
ALTER TYPE "AuditAction" RENAME TO "AuditAction_old";
CREATE TYPE "AuditAction" AS ENUM ('create', 'update', 'delete');
ALTER TABLE audit_logs ALTER COLUMN action TYPE "AuditAction" USING action::text::"AuditAction";
DROP TYPE "AuditAction_old";

-- 4.3 karyawan: akun, jabatan, dan tanggal masuk boleh kosong.
ALTER TABLE employees
  ALTER COLUMN user_id DROP NOT NULL,
  ALTER COLUMN position DROP NOT NULL,
  ALTER COLUMN start_date DROP NOT NULL;

-- 4.4 mutasi_asal_sesuai_jenis: kolom asal cocok dengan jenis mutasi.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_source_matches_type CHECK (
  (type = 'purchase' AND purchase_item_id IS NOT NULL)
  OR (type IN ('shipment_out', 'shipment_in') AND shipment_item_id IS NOT NULL)
  OR (type IN ('return_out', 'return_in') AND stock_return_item_id IS NOT NULL)
  OR (type = 'damaged' AND damaged_item_id IS NOT NULL)
  OR (type IN ('usage', 'adjustment', 'opening_stock') AND stock_count_id IS NOT NULL));

-- 4.4 mutasi_tinjau_hanya_penyesuaian: tanda kuning hanya untuk penyesuaian.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_review_only_adjustment CHECK (
  NOT needs_review OR type = 'adjustment');

-- 4.4 pengguna_email_huruf_kecil.
ALTER TABLE users ADD CONSTRAINT users_email_lowercase CHECK (email = lower(email));
