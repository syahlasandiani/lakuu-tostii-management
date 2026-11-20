-- Versi skripsi: aplikasi hanya memuat modul manajemen stok. Modul pemasukan, biaya operasional,
-- reimburse, absensi, dan gaji dihapus beserta tabelnya. Data karyawan diganti oleh kolom outlet
-- pada akun pengguna (users.warehouse_id).

-- Pindahkan outlet admin outlet dari data karyawan ke akunnya sebelum tabel karyawan dihapus.
ALTER TABLE "users" ADD COLUMN "warehouse_id" INTEGER;

UPDATE "users" AS u
SET "warehouse_id" = e."warehouse_id"
FROM "employees" AS e
WHERE e."user_id" = u."id";

-- Karyawan yang dinonaktifkan: akunnya ikut nonaktif.
UPDATE "users" AS u
SET "is_active" = false
FROM "employees" AS e
WHERE e."user_id" = u."id" AND e."status" = 'inactive';

-- DropForeignKey
ALTER TABLE "attendances" DROP CONSTRAINT "attendances_created_by_id_fkey";
ALTER TABLE "attendances" DROP CONSTRAINT "attendances_employee_id_fkey";
ALTER TABLE "daily_revenues" DROP CONSTRAINT "daily_revenues_created_by_id_fkey";
ALTER TABLE "daily_revenues" DROP CONSTRAINT "daily_revenues_warehouse_id_fkey";
ALTER TABLE "employees" DROP CONSTRAINT "employees_user_id_fkey";
ALTER TABLE "employees" DROP CONSTRAINT "employees_warehouse_id_fkey";
ALTER TABLE "operating_expenses" DROP CONSTRAINT "operating_expenses_created_by_id_fkey";
ALTER TABLE "operating_expenses" DROP CONSTRAINT "operating_expenses_paid_by_id_fkey";
ALTER TABLE "operating_expenses" DROP CONSTRAINT "operating_expenses_warehouse_id_fkey";
ALTER TABLE "purchases" DROP CONSTRAINT "purchases_paid_by_id_fkey";
ALTER TABLE "purchases" DROP CONSTRAINT "purchases_reimbursement_id_fkey";
ALTER TABLE "reimbursements" DROP CONSTRAINT "reimbursements_payee_id_fkey";

-- DropIndex
DROP INDEX "purchases_paid_by_id_reimbursement_id_idx";

-- AlterTable: penalang dan reimburse tidak lagi dicatat pada pembelian.
ALTER TABLE "purchases" DROP COLUMN "paid_by_id",
DROP COLUMN "reimbursement_id";

-- AlterTable: lokasi outlet hanya dipakai absensi.
ALTER TABLE "warehouses" DROP CONSTRAINT "warehouses_location_valid";
ALTER TABLE "warehouses" DROP COLUMN "geofence_radius",
DROP COLUMN "latitude",
DROP COLUMN "longitude";

-- DropTable (trigger dan CHECK pada tabel-tabel ini ikut terhapus)
DROP TABLE "attendances";
DROP TABLE "daily_revenues";
DROP TABLE "employees";
DROP TABLE "operating_expenses";
DROP TABLE "pay_rates";
DROP TABLE "reimbursements";

-- DropEnum
DROP TYPE "EmployeeStatus";
DROP TYPE "EmployeeType";
DROP TYPE "ExpenseCategory";
DROP TYPE "RevenueSource";

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Bagian manual ─────────────

-- Riwayat perubahan modul yang dihapus tidak lagi punya data yang dirujuk.
DELETE FROM "audit_logs"
WHERE "table_name" IN ('attendances', 'daily_revenues', 'employees', 'operating_expenses',
  'pay_rates', 'reimbursements');

-- Admin outlet wajib punya outlet; Super Admin tidak punya.
ALTER TABLE "users" ADD CONSTRAINT "users_outlet_matches_role" CHECK (
  ("role" = 'outlet_admin') = ("warehouse_id" IS NOT NULL));

-- Admin outlet hanya boleh ditempatkan di outlet, tidak di Gudang Pusat.
CREATE TRIGGER users_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id ON users
  FOR EACH ROW WHEN (NEW.warehouse_id IS NOT NULL) EXECUTE FUNCTION assert_outlet_warehouse();
