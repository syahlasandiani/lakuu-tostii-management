-- Spesifikasi 21 Okt 2026: satu usaha punya tepat satu outlet (Tostii dan Lakuu).
-- Lakuu FIB dan Lakuu Soedarto digabung menjadi satu outlet "Lakuu".
DO $$
DECLARE
  lakuu_id INTEGER;
  soedarto_id INTEGER;
  extra RECORD;
  business_name TEXT;
  new_business_id INTEGER;
BEGIN
  SELECT id INTO lakuu_id FROM warehouses WHERE name = 'Lakuu FIB';
  SELECT id INTO soedarto_id FROM warehouses WHERE name = 'Lakuu Soedarto';

  -- Soedarto yang belum punya transaksi: karyawan dan barang terdaftarnya pindah ke outlet Lakuu,
  -- lalu gudangnya dihapus. Stok dua tempat tidak bisa digabung tanpa merusak hitungannya.
  IF lakuu_id IS NOT NULL AND soedarto_id IS NOT NULL AND NOT (
    EXISTS (SELECT 1 FROM stock_movements WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM stock_counts WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM count_sessions WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM daily_revenues WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM operating_expenses WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM shipments WHERE to_warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM purchase_items WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM damaged_items WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM stock_requests WHERE warehouse_id = soedarto_id)
    OR EXISTS (SELECT 1 FROM stock_returns WHERE from_warehouse_id = soedarto_id)
  ) THEN
    UPDATE employees SET warehouse_id = lakuu_id WHERE warehouse_id = soedarto_id;
    INSERT INTO warehouse_items (item_id, warehouse_id, min_stock, created_at, updated_at)
      SELECT item_id, lakuu_id, min_stock, now(), now() FROM warehouse_items
      WHERE warehouse_id = soedarto_id
      ON CONFLICT (item_id, warehouse_id) DO NOTHING;
    DELETE FROM warehouse_items WHERE warehouse_id = soedarto_id;
    DELETE FROM warehouses WHERE id = soedarto_id;
  END IF;

  -- Outlet lain yang masih berbagi usaha (outlet uji, atau Soedarto yang sudah punya transaksi)
  -- dijadikan usaha sendiri supaya riwayatnya tetap utuh.
  FOR extra IN
    SELECT w.id, w.name FROM warehouses w
    WHERE w.type = 'outlet' AND w.id <> (
      SELECT MIN(o.id) FROM warehouses o WHERE o.type = 'outlet' AND o.business_id = w.business_id)
    ORDER BY w.id
  LOOP
    business_name := extra.name;
    IF EXISTS (SELECT 1 FROM businesses WHERE name = business_name) THEN
      business_name := extra.name || ' ' || extra.id;
    END IF;
    INSERT INTO businesses (name, created_at, updated_at) VALUES (business_name, now(), now())
      RETURNING id INTO new_business_id;
    UPDATE warehouses SET business_id = new_business_id WHERE id = extra.id;
  END LOOP;

  -- Nama outlet mengikuti nama usahanya.
  IF lakuu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM warehouses WHERE name = 'Lakuu') THEN
    UPDATE warehouses SET name = 'Lakuu' WHERE id = lakuu_id;
  END IF;
END $$;

-- Satu usaha paling banyak satu gudang outlet (spesifikasi 4.4, gudang_outlet_per_usaha).
CREATE UNIQUE INDEX warehouses_one_outlet_per_business ON warehouses (business_id)
  WHERE type = 'outlet';
