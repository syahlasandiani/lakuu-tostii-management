-- Absensi lewat tombol: waktu dari jam server dan lokasi HP, bukan jam yang diketik.
-- Data lama (jam bulat) diubah menjadi waktu WIB pada tanggalnya.

ALTER TABLE "attendances"
  ADD COLUMN "check_in_at" TIMESTAMPTZ,
  ADD COLUMN "check_out_at" TIMESTAMPTZ,
  ADD COLUMN "check_in_latitude" DECIMAL(9,6),
  ADD COLUMN "check_in_longitude" DECIMAL(9,6),
  ADD COLUMN "check_in_accuracy" INTEGER,
  ADD COLUMN "check_in_distance" INTEGER,
  ADD COLUMN "check_out_latitude" DECIMAL(9,6),
  ADD COLUMN "check_out_longitude" DECIMAL(9,6),
  ADD COLUMN "check_out_accuracy" INTEGER,
  ADD COLUMN "check_out_distance" INTEGER;

UPDATE "attendances" SET
  "check_in_at" = ("date"::timestamp + "check_in" * interval '1 hour') AT TIME ZONE 'Asia/Jakarta',
  "check_out_at" = ("date"::timestamp + "check_out" * interval '1 hour') AT TIME ZONE 'Asia/Jakarta';

ALTER TABLE "attendances" ALTER COLUMN "check_in_at" SET NOT NULL;
ALTER TABLE "attendances" DROP CONSTRAINT "attendances_hours_valid";
ALTER TABLE "attendances" DROP COLUMN "check_in", DROP COLUMN "check_out";

-- Pulang setelah masuk.
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_times_valid"
  CHECK ("check_out_at" IS NULL OR "check_out_at" > "check_in_at");

-- Lokasi outlet untuk absensi.
ALTER TABLE "warehouses"
  ADD COLUMN "latitude" DECIMAL(9,6),
  ADD COLUMN "longitude" DECIMAL(9,6),
  ADD COLUMN "geofence_radius" INTEGER NOT NULL DEFAULT 150;
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_location_valid" CHECK (
  "geofence_radius" BETWEEN 20 AND 2000
  AND ("latitude" IS NULL) = ("longitude" IS NULL)
  AND ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90)
  AND ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180));
