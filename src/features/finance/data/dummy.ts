// DATA CONTOH untuk tahap desain tampilan.
import type { WarehouseSlug } from "@/config/warehouses";
import type { DailyReportDraft } from "@/features/finance/types";

// Daftar awal dari form kertas; nantinya dikelola Super Admin (T9).
export const expenseCategories = ["Gas", "Es Batu", "Galon", "Insentif", "Lainnya"];

export const emptyReport: DailyReportDraft = {
  shifts: [
    { shiftNumber: 1, cash: null, qris: null },
    { shiftNumber: 2, cash: null, qris: null },
  ],
  goFood: null,
  grabFood: null,
  shopeeFood: null,
  expenses: [{ key: "expense-1", category: "", description: "", amount: null }],
  openingCash: null,
  cashDeposit: null,
  cashDifference: null,
  filledBy: "",
  note: "",
};

// Angka dari foto form Tostii tanggal 28 September 2026, untuk menguji hitungan total.
const tostiiSample: DailyReportDraft = {
  shifts: [
    { shiftNumber: 1, cash: 10000, qris: 749000 },
    { shiftNumber: 2, cash: 23000, qris: 205000 },
  ],
  goFood: null,
  grabFood: null,
  shopeeFood: 51400,
  expenses: [
    { key: "expense-1", category: "Es Batu", description: "1 pack", amount: 10000 },
    { key: "expense-2", category: "Insentif", description: "2 karyawan", amount: 20000 },
  ],
  openingCash: 100000,
  cashDeposit: 3000,
  cashDifference: null,
  filledBy: "",
  note: "",
};

export function getDummyReport(warehouse: WarehouseSlug): DailyReportDraft {
  return warehouse === "tostii" ? tostiiSample : emptyReport;
}
