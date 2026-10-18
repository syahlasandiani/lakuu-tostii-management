-- Milestone 4: Cek Stok harian, stok awal go-live, dan batas percobaan login.

-- AlterEnum
ALTER TYPE "CountType" ADD VALUE 'opening';

-- DropIndex
DROP INDEX "stock_counts_date_warehouse_id_item_id_key";

-- AlterTable
ALTER TABLE "stock_counts" ADD COLUMN     "type" "CountType" NOT NULL DEFAULT 'daily';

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
CREATE INDEX "login_attempts_email_ip_created_at_idx" ON "login_attempts"("email", "ip", "created_at");

-- CreateIndex
CREATE INDEX "stock_counts_warehouse_id_item_id_date_idx" ON "stock_counts"("warehouse_id", "item_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "stock_counts_date_warehouse_id_item_id_type_key" ON "stock_counts"("date", "warehouse_id", "item_id", "type");

