-- Tanggal kedaluwarsa wajib diisi saat pembelian untuk barang yang ditandai (keputusan
-- 6 Desember 2026, praktik umum gudang F&B: FEFO hanya untuk barang mudah basi; cup, tisu, dan gula
-- tidak perlu). Tanda awal: kategori Bahan Baku Segar dan Bahan Olahan (ASUMSI, bisa diubah per
-- barang di menu Barang).
ALTER TABLE "items" ADD COLUMN "requires_expiry" BOOLEAN NOT NULL DEFAULT false;

UPDATE items i SET requires_expiry = true
FROM categories c
WHERE c.id = i.category_id AND c.name IN ('Bahan Baku Segar', 'Bahan Olahan');
