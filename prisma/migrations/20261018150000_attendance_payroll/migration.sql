-- Milestone 6: tipe karyawan, absensi, dan tarif gaji bertanggal berlaku.

-- CreateEnum
CREATE TYPE "EmployeeType" AS ENUM ('permanent', 'intern');

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "type" "EmployeeType" NOT NULL DEFAULT 'permanent';

-- CreateTable
CREATE TABLE "attendances" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "check_in" SMALLINT NOT NULL,
    "check_out" SMALLINT NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pay_rates" (
    "id" SERIAL NOT NULL,
    "effective_from" DATE NOT NULL,
    "permanent_rate" DECIMAL(16,0) NOT NULL,
    "intern_rate" DECIMAL(16,0) NOT NULL,
    "incentive" DECIMAL(16,0) NOT NULL,
    "incentive_threshold" DECIMAL(16,0) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pay_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendances_date_idx" ON "attendances"("date");

-- CreateIndex
CREATE UNIQUE INDEX "attendances_employee_id_date_key" ON "attendances"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "pay_rates_effective_from_key" ON "pay_rates"("effective_from");

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Jam bulat, keluar setelah masuk, tanpa lewat tengah malam.
ALTER TABLE attendances ADD CONSTRAINT attendances_hours_valid
  CHECK (check_in >= 0 AND check_out <= 24 AND check_out > check_in);
-- Tarif dan nominal tidak negatif.
ALTER TABLE pay_rates ADD CONSTRAINT pay_rates_not_negative
  CHECK (permanent_rate >= 0 AND intern_rate >= 0 AND incentive >= 0 AND incentive_threshold >= 0);

-- Tarif bawaan dari spesifikasi (berlaku 1 Jan 2026). Menunggu konfirmasi client; diganti lewat
-- halaman Gaji dengan menambah tarif baru.
INSERT INTO pay_rates (effective_from, permanent_rate, intern_rate, incentive, incentive_threshold, updated_at)
VALUES ('2026-01-01', 7000, 5000, 10000, 1000000, now());
