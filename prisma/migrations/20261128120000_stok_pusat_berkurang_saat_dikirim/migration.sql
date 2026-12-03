-- Aturan baru pengiriman (keputusan 28 November 2026): stok Gudang Pusat berkurang saat kiriman
-- dicatat, sebesar jumlah dikirim dan bertanggal kirim, bukan lagi saat outlet menekan Diterima.
-- Stok outlet tetap bertambah saat Diterima. Selisih "Kembali ke Pusat" menambah stok Pusat pada
-- hari keputusan; "Hilang" tidak mengubah stok. Aturan ini sama untuk kiriman dari Pusat dan dari
-- pembelian langsung, jadi hanya mutasi Pusat milik kiriman dari Pusat yang ditulis ulang.

-- 1. Mutasi Pusat lama dari kiriman Pusat: keluar saat diterima, dan hilang sebagai penyesuaian.
DELETE FROM stock_movements m
USING shipment_items si, shipments s, warehouses w
WHERE m.shipment_item_id = si.id
  AND si.shipment_id = s.id
  AND s.purchase_id IS NULL
  AND m.warehouse_id = w.id
  AND w.type = 'central';

-- 2. Keluar dari Pusat pada tanggal kirim sebesar jumlah dikirim (juga kiriman yang masih diantar).
INSERT INTO stock_movements (date, warehouse_id, item_id, quantity, type, shipment_item_id, updated_at)
SELECT s.date, w.id, si.item_id, -si.quantity, 'shipment_out'::"MovementType", si.id, now()
FROM shipment_items si
JOIN shipments s ON s.id = si.shipment_id
CROSS JOIN warehouses w
WHERE s.purchase_id IS NULL
  AND w.type = 'central';

-- 3. Selisih yang sudah diputuskan kembali ke Pusat: masuk lagi pada hari keputusan (WIB).
INSERT INTO stock_movements (date, warehouse_id, item_id, quantity, type, shipment_item_id, updated_at)
SELECT (si.resolved_at AT TIME ZONE 'Asia/Jakarta')::date, w.id, si.item_id,
       si.quantity - si.received_quantity, 'shipment_in'::"MovementType", si.id, now()
FROM shipment_items si
JOIN shipments s ON s.id = si.shipment_id
CROSS JOIN warehouses w
WHERE s.purchase_id IS NULL
  AND si.shortfall_action = 'returned'
  AND si.quantity > si.received_quantity
  AND w.type = 'central';

-- 4. Penyesuaian kini hanya berasal dari rekap stok (barang hilang di jalan tidak membuat mutasi).
ALTER TABLE stock_movements DROP CONSTRAINT stock_movements_source_matches_type;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_source_matches_type CHECK (
  (type = 'purchase' AND purchase_item_id IS NOT NULL)
  OR (type IN ('shipment_out', 'shipment_in') AND shipment_item_id IS NOT NULL)
  OR (type IN ('usage', 'opening_stock', 'adjustment') AND stock_count_id IS NOT NULL));
