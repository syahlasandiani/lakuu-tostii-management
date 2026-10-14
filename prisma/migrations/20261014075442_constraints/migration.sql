-- Batasan yang tidak bisa ditulis di skema Prisma (briefing: Batasan SQL manual).

-- Tepat satu kolom asal pada setiap baris mutasi.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_one_source CHECK (
  num_nonnulls(purchase_item_id, shipment_item_id, stock_return_item_id,
               damaged_item_id, stock_count_id) = 1);

-- Tanda jumlah harus cocok dengan jenis mutasi.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_sign_matches_type CHECK (
  (type IN ('purchase', 'shipment_in', 'return_in', 'opening_stock') AND quantity > 0)
  OR (type IN ('shipment_out', 'return_out', 'damaged', 'usage') AND quantity < 0)
  OR (type = 'adjustment' AND quantity <> 0));

-- Pusat tidak punya usaha; outlet wajib punya.
ALTER TABLE warehouses ADD CONSTRAINT warehouses_business_matches_type CHECK (
  (type = 'central' AND business_id IS NULL)
  OR (type = 'outlet' AND business_id IS NOT NULL));

-- Hanya satu gudang Pusat.
CREATE UNIQUE INDEX warehouses_single_central ON warehouses (type) WHERE type = 'central';

-- Jumlah tidak boleh nol atau negatif pada dokumen sumber; nilai uang tidak boleh negatif.
ALTER TABLE purchase_items      ADD CONSTRAINT purchase_items_quantity_positive      CHECK (quantity > 0);
ALTER TABLE shipment_items      ADD CONSTRAINT shipment_items_quantity_positive      CHECK (quantity > 0);
ALTER TABLE stock_return_items  ADD CONSTRAINT stock_return_items_quantity_positive  CHECK (quantity > 0);
ALTER TABLE stock_request_items ADD CONSTRAINT stock_request_items_quantity_positive CHECK (requested_quantity > 0 AND (approved_quantity IS NULL OR approved_quantity >= 0));
ALTER TABLE damaged_items       ADD CONSTRAINT damaged_items_quantity_positive       CHECK (quantity > 0);
ALTER TABLE stock_counts        ADD CONSTRAINT stock_counts_not_negative             CHECK (physical_quantity >= 0);
ALTER TABLE warehouse_items     ADD CONSTRAINT warehouse_items_min_stock_not_negative CHECK (min_stock >= 0);
ALTER TABLE item_prices         ADD CONSTRAINT item_prices_not_negative              CHECK (price_per_unit >= 0);
ALTER TABLE daily_revenues      ADD CONSTRAINT daily_revenues_not_negative           CHECK (amount >= 0);
ALTER TABLE purchase_receipts   ADD CONSTRAINT purchase_receipts_amount_not_negative CHECK (amount >= 0);
ALTER TABLE reimbursements      ADD CONSTRAINT reimbursements_total_not_negative     CHECK (total >= 0);

-- Periode selalu tanggal 1.
ALTER TABLE periods ADD CONSTRAINT periods_first_of_month CHECK (EXTRACT(DAY FROM month) = 1);

-- Tanggal berlaku pengiriman sama dengan tanggal kirim atau sesudahnya.
ALTER TABLE shipments ADD CONSTRAINT shipments_effective_not_before_date CHECK (effective_date >= date);
