-- Opname Gudang Pusat (keputusan 3 Desember 2026): Super Admin menghitung fisik stok Pusat secara
-- berkala. Hasilnya dicatat sebagai sisa di akhir hari; selisih dengan catatan menjadi penyesuaian
-- (lebih atau kurang). Catatan wajib bila ada selisih (diperiksa aplikasi).
ALTER TABLE "count_sessions" ADD COLUMN "note" TEXT;

-- Opname hanya untuk Gudang Pusat; rekap harian hanya untuk outlet.
CREATE FUNCTION count_type_matches_warehouse() RETURNS trigger AS $$
DECLARE
  kind "WarehouseType";
BEGIN
  SELECT type INTO kind FROM warehouses WHERE id = NEW.warehouse_id;
  IF NEW.type = 'stocktake' AND kind <> 'central' THEN
    RAISE EXCEPTION 'Opname hanya untuk Gudang Pusat';
  END IF;
  IF NEW.type = 'daily' AND kind <> 'outlet' THEN
    RAISE EXCEPTION 'Rekap stok harian hanya untuk outlet';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER count_sessions_type_matches_warehouse
  BEFORE INSERT OR UPDATE ON count_sessions
  FOR EACH ROW EXECUTE FUNCTION count_type_matches_warehouse();
CREATE TRIGGER stock_counts_type_matches_warehouse
  BEFORE INSERT OR UPDATE ON stock_counts
  FOR EACH ROW EXECUTE FUNCTION count_type_matches_warehouse();
