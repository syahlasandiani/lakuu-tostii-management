-- Skema awal Manajemen Stok Lakuu & Tostii (gabungan seluruh migrasi pengembangan sebelumnya).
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
CREATE TYPE "CountType" AS ENUM ('daily', 'opening');

-- CreateEnum
CREATE TYPE "CountStatus" AS ENUM ('completed', 'holiday');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('purchase', 'shipment_out', 'shipment_in', 'usage', 'adjustment', 'opening_stock');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('open', 'closed');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('in_transit', 'received');

-- CreateEnum
CREATE TYPE "ShortfallAction" AS ENUM ('returned', 'lost');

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
    "warehouse_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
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
    "created_by_id" INTEGER NOT NULL,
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
CREATE TABLE "shipments" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "to_warehouse_id" INTEGER NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "note" TEXT,
    "carrier_name" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'in_transit',
    "received_by_id" INTEGER,
    "received_at" TIMESTAMPTZ,
    "receipt_note" TEXT,
    "receiver_name" TEXT,
    "receiver_signature" TEXT,
    "signed_at" TIMESTAMPTZ,
    "purchase_id" INTEGER,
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
    "received_quantity" DECIMAL(14,3),
    "shortfall_action" "ShortfallAction",
    "shortfall_note" TEXT,
    "resolved_by_id" INTEGER,
    "resolved_at" TIMESTAMPTZ,
    "purchase_item_id" INTEGER,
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
    "purchase_item_id" INTEGER,
    "shipment_item_id" INTEGER,
    "stock_count_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "items_code_key" ON "items"("code");

-- CreateIndex
CREATE UNIQUE INDEX "item_prices_item_id_effective_from_key" ON "item_prices"("item_id", "effective_from");

-- CreateIndex
CREATE INDEX "purchases_date_idx" ON "purchases"("date");

-- CreateIndex
CREATE INDEX "purchase_receipts_purchase_id_idx" ON "purchase_receipts"("purchase_id");

-- CreateIndex
CREATE INDEX "purchase_items_purchase_id_idx" ON "purchase_items"("purchase_id");

-- CreateIndex
CREATE INDEX "shipments_to_warehouse_id_date_idx" ON "shipments"("to_warehouse_id", "date");

-- CreateIndex
CREATE INDEX "shipments_status_idx" ON "shipments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_purchase_id_to_warehouse_id_key" ON "shipments"("purchase_id", "to_warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipment_items_purchase_item_id_key" ON "shipment_items"("purchase_item_id");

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
ALTER TABLE "users" ADD CONSTRAINT "users_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_prices" ADD CONSTRAINT "item_prices_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_receipts" ADD CONSTRAINT "purchase_receipts_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_to_warehouse_id_fkey" FOREIGN KEY ("to_warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_purchase_item_id_fkey" FOREIGN KEY ("purchase_item_id") REFERENCES "purchase_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_purchase_item_id_fkey" FOREIGN KEY ("purchase_item_id") REFERENCES "purchase_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_shipment_item_id_fkey" FOREIGN KEY ("shipment_item_id") REFERENCES "shipment_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_stock_count_id_fkey" FOREIGN KEY ("stock_count_id") REFERENCES "stock_counts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE purchase_receipts ADD CONSTRAINT purchase_receipts_amount_not_negative  CHECK (amount >= 0);

-- Mutasi stok: tepat satu kolom asal, dan tanda jumlah serta kolom asal cocok dengan jenis mutasi.
-- Penyesuaian berasal dari rekap stok, atau dari barang kiriman yang dicatat hilang.
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_one_source CHECK (
  num_nonnulls(purchase_item_id, shipment_item_id, stock_count_id) = 1);

ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_sign_matches_type CHECK (
  (type IN ('purchase', 'shipment_in', 'opening_stock') AND quantity > 0)
  OR (type IN ('shipment_out', 'usage') AND quantity < 0)
  OR (type = 'adjustment' AND quantity <> 0));

ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_source_matches_type CHECK (
  (type = 'purchase' AND purchase_item_id IS NOT NULL)
  OR (type IN ('shipment_out', 'shipment_in') AND shipment_item_id IS NOT NULL)
  OR (type IN ('usage', 'opening_stock') AND stock_count_id IS NOT NULL)
  OR (type = 'adjustment' AND (stock_count_id IS NOT NULL OR shipment_item_id IS NOT NULL)));

-- Pengiriman: kiriman diterima selalu punya waktu terima; kiriman yang masih diantar belum punya
-- data terima.
ALTER TABLE shipments ADD CONSTRAINT shipments_receipt_matches_status CHECK (
  (status = 'in_transit' AND received_at IS NULL AND received_by_id IS NULL AND receipt_note IS NULL)
  OR (status = 'received' AND received_at IS NOT NULL));

-- Tanda tangan penerima hanya untuk kiriman yang sudah diterima, dan selalu lengkap (nama, gambar,
-- waktu).
ALTER TABLE shipments ADD CONSTRAINT shipments_signature_after_receipt CHECK (
  (receiver_name IS NULL AND receiver_signature IS NULL AND signed_at IS NULL)
  OR (status = 'received' AND receiver_name IS NOT NULL AND receiver_signature IS NOT NULL
      AND signed_at IS NOT NULL));

-- Jumlah diterima antara 0 dan jumlah dikirim. Keputusan selisih hanya untuk barang yang kurang,
-- dan selalu lengkap dengan siapa dan kapan.
ALTER TABLE shipment_items ADD CONSTRAINT shipment_items_received_within_sent CHECK (
  received_quantity IS NULL OR (received_quantity >= 0 AND received_quantity <= quantity));
ALTER TABLE shipment_items ADD CONSTRAINT shipment_items_shortfall_valid CHECK (
  (shortfall_action IS NULL AND resolved_at IS NULL AND resolved_by_id IS NULL AND shortfall_note IS NULL)
  OR (shortfall_action IS NOT NULL AND resolved_at IS NOT NULL
      AND received_quantity IS NOT NULL AND received_quantity < quantity));

-- Gudang: Pusat tidak punya usaha, outlet wajib punya; hanya satu Pusat; satu usaha paling
-- banyak satu outlet.
ALTER TABLE warehouses ADD CONSTRAINT warehouses_business_matches_type CHECK (
  (type = 'central' AND business_id IS NULL)
  OR (type = 'outlet' AND business_id IS NOT NULL));

CREATE UNIQUE INDEX warehouses_single_central ON warehouses (type) WHERE type = 'central';
CREATE UNIQUE INDEX warehouses_one_outlet_per_business ON warehouses (business_id)
  WHERE type = 'outlet';

-- Periode selalu tanggal 1.
ALTER TABLE periods ADD CONSTRAINT periods_first_of_month CHECK (EXTRACT(DAY FROM month) = 1);

-- Email pengguna selalu huruf kecil.
ALTER TABLE users ADD CONSTRAINT users_email_lowercase CHECK (email = lower(email));

-- Admin outlet wajib punya outlet; Super Admin tidak punya.
ALTER TABLE users ADD CONSTRAINT users_outlet_matches_role CHECK (
  (role = 'outlet_admin') = (warehouse_id IS NOT NULL));

-- Admin outlet hanya boleh ditempatkan di outlet, tidak di Gudang Pusat.
CREATE FUNCTION assert_outlet_warehouse() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM warehouses WHERE id = NEW.warehouse_id AND type = 'outlet') THEN
    RAISE EXCEPTION '% hanya boleh menunjuk gudang outlet', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id ON users
  FOR EACH ROW WHEN (NEW.warehouse_id IS NOT NULL) EXECUTE FUNCTION assert_outlet_warehouse();
