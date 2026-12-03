-- Target stok per barang per lokasi (keputusan 3 Desember 2026). Di Gudang Pusat sebagai stok
-- maksimum untuk daftar belanja (min-max); di outlet sebagai stok yang diinginkan, untuk saran
-- jumlah permintaan stok. Kosong bila belum diatur.
ALTER TABLE "warehouse_items" ADD COLUMN "target_stock" DECIMAL(14,3);

ALTER TABLE warehouse_items ADD CONSTRAINT warehouse_items_target_at_least_min CHECK (
  target_stock IS NULL OR (target_stock > 0 AND target_stock >= min_stock));
