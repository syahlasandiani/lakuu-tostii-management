-- Milestone 7: biaya operasional dan reimburse per bulan.

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('electricity', 'dues', 'internet', 'other');

-- AlterTable
ALTER TABLE "reimbursements" ADD COLUMN     "cancelled_at" TIMESTAMPTZ,
ADD COLUMN     "month" DATE;
UPDATE "reimbursements" SET "month" = date_trunc('month', "paid_on")::date;
ALTER TABLE "reimbursements" ALTER COLUMN "month" SET NOT NULL;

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

-- CreateIndex
CREATE INDEX "operating_expenses_warehouse_id_date_idx" ON "operating_expenses"("warehouse_id", "date");

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_paid_by_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_expenses" ADD CONSTRAINT "operating_expenses_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Nominal lebih dari 0; kategori "lainnya" wajib keterangan; bulan reimburse selalu tanggal 1.
ALTER TABLE operating_expenses ADD CONSTRAINT operating_expenses_amount_positive CHECK (amount > 0);
ALTER TABLE operating_expenses ADD CONSTRAINT operating_expenses_other_described
  CHECK (category <> 'other' OR length(trim(coalesce(description, ''))) > 0);
ALTER TABLE reimbursements ADD CONSTRAINT reimbursements_month_first_day
  CHECK (extract(day FROM month) = 1);

-- Biaya operasional selalu milik outlet, bukan Pusat.
CREATE TRIGGER operating_expenses_outlet_only BEFORE INSERT OR UPDATE OF warehouse_id
  ON operating_expenses FOR EACH ROW EXECUTE FUNCTION assert_outlet_warehouse();
