-- Skema awal Lakuu & Tostii Management (gabungan seluruh migrasi pengembangan sebelumnya).
-- Bagian Prisma dibuat dari prisma/schema.prisma; bagian manual di bawahnya berisi aturan yang
-- tidak bisa ditulis di skema Prisma.

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('super_admin', 'outlet_admin');

-- CreateEnum
CREATE TYPE "WarehouseType" AS ENUM ('central', 'outlet');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('liter', 'ml', 'kg', 'gram', 'pcs', 'pack');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "EmployeeType" AS ENUM ('permanent', 'intern');

-- CreateEnum
CREATE TYPE "CountType" AS ENUM ('daily', 'opening');

-- CreateEnum
CREATE TYPE "CountStatus" AS ENUM ('completed', 'holiday');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('purchase', 'shipment_out', 'shipment_in', 'usage', 'adjustment', 'opening_stock');

-- CreateEnum
CREATE TYPE "RevenueSource" AS ENUM ('cash', 'qris', 'gofood', 'grabfood', 'shopeefood');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('electricity', 'dues', 'internet', 'other');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('open', 'closed');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('create', 'update', 'delete');

-- CreateTable
CREATE TABLE "businesses" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" "WarehouseType" NOT NULL,
    "business_id" INTEGER,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "geofence_radius" INTEGER NOT NULL DEFAULT 150,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "position" TEXT,
    "type" "EmployeeType" NOT NULL DEFAULT 'permanent',
    "start_date" DATE,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'active',
    "user_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_id" INTEGER NOT NULL,
    "unit" "Unit" NOT NULL,
    "status" "ItemStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_items" (
    "item_id" INTEGER NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "min_stock" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "warehouse_items_pkey" PRIMARY KEY ("item_id","warehouse_id")
);

-- CreateTable
CREATE TABLE "item_prices" (
    "id" SERIAL NOT NULL,
    "item_id" INTEGER NOT NULL,
    "price_per_unit" DECIMAL(14,2) NOT NULL,
    "effective_from" DATE NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "item_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "paid_by_id" INTEGER NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "reimbursement_id" INTEGER,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_receipts" (
    "id" SERIAL NOT NULL,
    "purchase_id" INTEGER NOT NULL,
    "file_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "amount" DECIMAL(16,0) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "purchase_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_items" (
    "id" SERIAL NOT NULL,
    "purchase_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "purchase_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reimbursements" (
    "id" SERIAL NOT NULL,
    "payee_id" INTEGER NOT NULL,
    "month" DATE NOT NULL,
    "paid_on" DATE NOT NULL,
    "total" DECIMAL(16,0) NOT NULL,
    "note" TEXT,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "reimbursements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "to_warehouse_id" INTEGER NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_items" (
    "id" SERIAL NOT NULL,
    "shipment_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "shipment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "count_sessions" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "type" "CountType" NOT NULL,
    "status" "CountStatus" NOT NULL,
    "no_change" BOOLEAN NOT NULL DEFAULT false,
    "completed_by_id" INTEGER NOT NULL,
    "completed_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "count_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_counts" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "type" "CountType" NOT NULL DEFAULT 'daily',
    "physical_quantity" DECIMAL(14,3) NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_counts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "type" "MovementType" NOT NULL,
    "needs_review" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMPTZ,
    "review_note" TEXT,
    "purchase_item_id" INTEGER,
    "shipment_item_id" INTEGER,
    "stock_count_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_revenues" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "source" "RevenueSource" NOT NULL,
    "amount" DECIMAL(16,0) NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "daily_revenues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operating_expenses" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "warehouse_id" INTEGER NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(16,0) NOT NULL,
    "paid_by_id" INTEGER NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "operating_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendances" (
    "id" SERIAL NOT NULL,
    "employee_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "check_in_at" TIMESTAMPTZ NOT NULL,
    "check_out_at" TIMESTAMPTZ,
    "check_in_latitude" DECIMAL(9,6),
    "check_in_longitude" DECIMAL(9,6),
    "check_in_accuracy" INTEGER,
    "check_in_distance" INTEGER,
    "check_out_latitude" DECIMAL(9,6),
    "check_out_longitude" DECIMAL(9,6),
    "check_out_accuracy" INTEGER,
    "check_out_distance" INTEGER,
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

-- CreateTable
CREATE TABLE "periods" (
    "id" SERIAL NOT NULL,
    "month" DATE NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'open',
    "closed_by_id" INTEGER,
    "closed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "table_name" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "reason" TEXT,
    "changed_by_id" INTEGER,
    "changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "succeeded" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "businesses_name_key" ON "businesses"("name");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_name_key" ON "warehouses"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "employees_user_id_key" ON "employees"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "items_code_key" ON "items"("code");

-- CreateIndex
CREATE UNIQUE INDEX "item_prices_item_id_effective_from_key" ON "item_prices"("item_id", "effective_from");

-- CreateIndex
CREATE INDEX "purchases_date_idx" ON "purchases"("date");

-- CreateIndex
CREATE INDEX "purchases_paid_by_id_reimbursement_id_idx" ON "purchases"("paid_by_id", "reimbursement_id");

-- CreateIndex
CREATE INDEX "purchase_receipts_purchase_id_idx" ON "purchase_receipts"("purchase_id");

-- CreateIndex
CREATE INDEX "purchase_items_purchase_id_idx" ON "purchase_items"("purchase_id");

-- CreateIndex
CREATE INDEX "shipments_to_warehouse_id_date_idx" ON "shipments"("to_warehouse_id", "date");

-- CreateIndex
CREATE INDEX "shipment_items_shipment_id_idx" ON "shipment_items"("shipment_id");

-- CreateIndex
CREATE UNIQUE INDEX "count_sessions_date_warehouse_id_type_key" ON "count_sessions"("date", "warehouse_id", "type");

-- CreateIndex
CREATE INDEX "stock_counts_warehouse_id_item_id_date_idx" ON "stock_counts"("warehouse_id", "item_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "stock_counts_date_warehouse_id_item_id_type_key" ON "stock_counts"("date", "warehouse_id", "item_id", "type");

-- CreateIndex
CREATE INDEX "stock_movements_warehouse_id_item_id_date_idx" ON "stock_movements"("warehouse_id", "item_id", "date");

-- CreateIndex
CREATE INDEX "stock_movements_needs_review_idx" ON "stock_movements"("needs_review");

-- CreateIndex
CREATE UNIQUE INDEX "daily_revenues_date_warehouse_id_source_key" ON "daily_revenues"("date", "warehouse_id", "source");

-- CreateIndex
CREATE INDEX "operating_expenses_warehouse_id_date_idx" ON "operating_expenses"("warehouse_id", "date");

-- CreateIndex
CREATE INDEX "attendances_date_idx" ON "attendances"("date");

-- CreateIndex
CREATE UNIQUE INDEX "attendances_employee_id_date_key" ON "attendances"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "pay_rates_effective_from_key" ON "pay_rates"("effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "periods_month_key" ON "periods"("month");

-- CreateIndex
CREATE INDEX "audit_logs_changed_at_idx" ON "audit_logs"("changed_at");

-- CreateIndex
CREATE INDEX "audit_logs_table_name_record_id_idx" ON "audit_logs"("table_name", "record_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "login_attempts_email_ip_created_at_idx" ON "login_attempts"("email", "ip", "created_at");

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_prices" ADD CONSTRAINT "item_prices_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_reimbursement_id_fkey" FOREIGN KEY ("reimbursement_id") REFERENCES "reimbursements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipts" ADD CONSTRAINT "purchase_receipts_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reimbursements" ADD CONSTRAINT "reimbursements_payee_id_fkey" FOREIGN KEY ("payee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_to_warehouse_id_fkey" FOREIGN KEY ("to_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "count_sessions" ADD CONSTRAINT "count_sessions_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "count_sessions" ADD CONSTRAINT "count_sessions_completed_by_id_fkey" FOREIGN KEY ("completed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_purchase_item_id_fkey" FOREIGN KEY ("purchase_item_id") REFERENCES "purchase_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_shipment_item_id_fkey" FOREIGN KEY ("shipment_item_id") REFERENCES "shipment_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_stock_count_id_fkey" FOREIGN KEY ("stock_count_id") REFERENCES "stock_counts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_revenues" ADD CONSTRAINT "daily_revenues_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_revenues" ADD CONSTRAINT "daily_revenues_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periods" ADD CONSTRAINT "periods_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ───────────── Bagian manual: aturan yang tidak bisa ditulis di skema Prisma ─────────────
-- Batasan CHECK, indeks parsial, dan trigger. Nama aturan mengikuti Spesifikasi Sistem 4.4.

-- Jumlah tidak boleh nol atau negatif pada dokumen sumber; nilai uang tidak boleh negatif.
ALTER TABLE purchase_items    ADD CONSTRAINT purchase_items_quantity_positive       CHECK (quantity > 0);
ALTER TABLE shipment_items    ADD CONSTRAINT shipment_items_quantity_positive       CHECK (quantity > 0);
ALTER TABLE stock_counts      ADD CONSTRAINT stock_counts_not_negative              CHECK (physical_quantity >= 0);
ALTER TABLE warehouse_items   ADD CONSTRAINT warehouse_items_min_stock_not_negative CHECK (min_stock >= 0);
ALTER TABLE item_prices       ADD CONSTRAINT item_prices_not_negative               CHECK (price_per_unit >= 0);
ALTER TABLE daily_revenues    ADD CONSTRAINT daily_revenues_not_negative            CHECK (amount >= 0);
ALTER TABLE purchase_receipts ADD CONSTRAINT purchase_receipts_amount_not_negative  CHECK (amount >= 0);
ALTER TABLE reimbursements    ADD CONSTRAINT reimbursements_total_not_negative      CHECK (total >= 0);

-- Mutasi stok: tepat satu kolom asal, tanda jumlah dan kolom asal cocok dengan jenis mutasi,
-- dan tanda kuning hanya untuk penyesuaian.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_one_source CHECK (
  num_nonnulls(purchase_item_id, shipment_item_id, stock_count_id) = 1);

ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_sign_matches_type CHECK (
  (type IN ('purchase', 'shipment_in', 'opening_stock') AND quantity > 0)
  OR (type IN ('shipment_out', 'usage') AND quantity < 0)
  OR (type = 'adjustment' AND quantity <> 0));

ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_source_matches_type CHECK (
  (type = 'purchase' AND purchase_item_id IS NOT NULL)
  OR (type IN ('shipment_out', 'shipment_in') AND shipment_item_id IS NOT NULL)
  OR (type IN ('usage', 'adjustment', 'opening_stock') AND stock_count_id IS NOT NULL));

ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_review_only_adjustment CHECK (
  NOT needs_review OR type = 'adjustment');

-- Gudang: Pusat tidak punya usaha, outlet wajib punya; hanya satu Pusat; satu usaha paling
-- banyak satu outlet; lokasi absensi valid (radius 20-2000 m, lintang dan bujur berpasangan).
ALTER TABLE warehouses ADD CONSTRAINT warehouses_business_matches_type CHECK (
  (type = 'central' AND business_id IS NULL)
  OR (type = 'outlet' AND business_id IS NOT NULL));

CREATE UNIQUE INDEX warehouses_single_central ON warehouses (type) WHERE type = 'central';
CREATE UNIQUE INDEX warehouses_one_outlet_per_business ON warehouses (business_id)
  WHERE type = 'outlet';

ALTER TABLE warehouses ADD CONSTRAINT warehouses_location_valid CHECK (
  geofence_radius BETWEEN 20 AND 2000
  AND (latitude IS NULL) = (longitude IS NULL)
  AND (latitude IS NULL OR latitude BETWEEN -90 AND 90)
  AND (longitude IS NULL OR longitude BETWEEN -180 AND 180));

-- Absensi: jam pulang setelah jam masuk.
ALTER TABLE attendances ADD CONSTRAINT attendances_times_valid CHECK (
  check_out_at IS NULL OR check_out_at > check_in_at);

-- Tarif gaji tidak boleh negatif.
ALTER TABLE pay_rates ADD CONSTRAINT pay_rates_not_negative CHECK (
  permanent_rate >= 0 AND intern_rate >= 0 AND incentive >= 0 AND incentive_threshold >= 0);

-- Biaya operasional: nominal lebih dari 0; kategori "lainnya" wajib keterangan.
ALTER TABLE operating_expenses ADD CONSTRAINT operating_expenses_amount_positive CHECK (amount > 0);
ALTER TABLE operating_expenses ADD CONSTRAINT operating_expenses_other_described CHECK (
  category <> 'other' OR length(trim(coalesce(description, ''))) > 0);

-- Periode dan bulan reimburse selalu tanggal 1.
ALTER TABLE periods ADD CONSTRAINT periods_first_of_month CHECK (EXTRACT(DAY FROM month) = 1);
ALTER TABLE reimbursements ADD CONSTRAINT reimbursements_month_first_day CHECK (
  EXTRACT(DAY FROM month) = 1);

-- Email pengguna selalu huruf kecil.
ALTER TABLE users ADD CONSTRAINT users_email_lowercase CHECK (email = lower(email));

-- Karyawan, pemasukan harian, dan biaya operasional hanya boleh menunjuk outlet, tidak boleh Pusat.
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
CREATE TRIGGER operating_expenses_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id
  ON operating_expenses FOR EACH ROW EXECUTE FUNCTION assert_outlet_warehouse();

-- Tarif bawaan dari spesifikasi (berlaku 1 Jan 2026).
INSERT INTO pay_rates (effective_from, permanent_rate, intern_rate, incentive, incentive_threshold, updated_at)
VALUES ('2026-01-01', 7000, 5000, 10000, 1000000, now());

