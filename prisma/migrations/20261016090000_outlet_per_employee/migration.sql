-- Lakuu punya dua outlet (FIB dan Soedarto), jadi karyawan dan pemasukan harian
-- dicatat per outlet, bukan per usaha. Usahanya tetap bisa diturunkan dari outlet.

-- Karyawan: pindahkan ke outlet pertama usahanya (data lama hanya punya satu outlet per usaha).
ALTER TABLE "employees" ADD COLUMN "warehouse_id" INTEGER;
UPDATE "employees" e SET "warehouse_id" = (
  SELECT w."id" FROM "warehouses" w
  WHERE w."business_id" = e."business_id" AND w."type" = 'outlet'
  ORDER BY w."id" LIMIT 1);
ALTER TABLE "employees" ALTER COLUMN "warehouse_id" SET NOT NULL;
ALTER TABLE "employees" DROP CONSTRAINT "employees_business_id_fkey";
ALTER TABLE "employees" DROP COLUMN "business_id";
ALTER TABLE "employees" ADD CONSTRAINT "employees_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Pemasukan harian: sama, per outlet.
ALTER TABLE "daily_revenues" ADD COLUMN "warehouse_id" INTEGER;
UPDATE "daily_revenues" r SET "warehouse_id" = (
  SELECT w."id" FROM "warehouses" w
  WHERE w."business_id" = r."business_id" AND w."type" = 'outlet'
  ORDER BY w."id" LIMIT 1);
ALTER TABLE "daily_revenues" ALTER COLUMN "warehouse_id" SET NOT NULL;
ALTER TABLE "daily_revenues" DROP CONSTRAINT "daily_revenues_business_id_fkey";
DROP INDEX "daily_revenues_date_business_id_source_key";
ALTER TABLE "daily_revenues" DROP COLUMN "business_id";
CREATE UNIQUE INDEX "daily_revenues_date_warehouse_id_source_key" ON "daily_revenues"("date", "warehouse_id", "source");
ALTER TABLE "daily_revenues" ADD CONSTRAINT "daily_revenues_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Karyawan dan pemasukan hanya boleh menunjuk outlet, tidak boleh Pusat.
CREATE FUNCTION assert_outlet_warehouse() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM warehouses WHERE id = NEW.warehouse_id AND type = 'outlet') THEN
    RAISE EXCEPTION '% hanya boleh menunjuk gudang outlet', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER employees_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id ON employees
  FOR EACH ROW EXECUTE FUNCTION assert_outlet_warehouse();
CREATE TRIGGER daily_revenues_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id ON daily_revenues
  FOR EACH ROW EXECUTE FUNCTION assert_outlet_warehouse();
