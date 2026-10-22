import { redirect } from "next/navigation";

// Laporan Keuangan dibuka di tab Laba Rugi.
export default function FinancePage() {
  redirect("/super/finance/profit-loss");
}
