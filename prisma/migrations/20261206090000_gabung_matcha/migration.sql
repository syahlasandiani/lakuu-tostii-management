-- Matcha Lakuu dan Tostii adalah barang yang sama, dihitung per gram (keputusan client
-- 6 Desember 2026):
--   BHN-115 "Matcha Powder (Porsi)" Lakuu      → BHN-205 "Bubuk Matcha" (gram)
--   BHN-119 "Matcha Strawberry 500 Gram" Lakuu → BHN-207 "Matcha Strawberry" (gram)
-- Barang pengganti didaftarkan di gudang tempat barang lama terdaftar. Barang lama dinonaktifkan
-- (bukan dihapus) supaya riwayatnya tetap utuh. Stok barang lama TIDAK dipindahkan karena satuannya
-- berbeda (porsi/pack ke gram); bila sudah ada stok nyata, catat ulang lewat opname dalam gram.

INSERT INTO warehouse_items (item_id, warehouse_id, updated_at)
SELECT n.id, wi.warehouse_id, now()
FROM (VALUES ('BHN-115', 'BHN-205'), ('BHN-119', 'BHN-207')) AS m (old_code, new_code)
JOIN items o ON o.code = m.old_code
JOIN items n ON n.code = m.new_code
JOIN warehouse_items wi ON wi.item_id = o.id
ON CONFLICT (item_id, warehouse_id) DO NOTHING;

-- Harga master Matcha Strawberry dari harga Lakuu: Rp40.000 per pack 500 gram = Rp80 per gram,
-- berlaku sejak 1 Januari 2026 seperti harga Lakuu lainnya. Hanya bila barang itu belum berharga.
INSERT INTO item_prices (item_id, price_per_unit, effective_from, updated_at)
SELECT n.id, 80, DATE '2026-01-01', now()
FROM items n
WHERE n.code = 'BHN-207'
  AND NOT EXISTS (SELECT 1 FROM item_prices p WHERE p.item_id = n.id);

UPDATE items SET status = 'inactive', updated_at = now()
WHERE code IN ('BHN-115', 'BHN-119') AND status = 'active';
