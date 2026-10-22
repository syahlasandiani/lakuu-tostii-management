import { redirect } from "next/navigation";

// Laporan Keuangan dibuka di tab Laba rugi.
export default function FinancePage() {
  redirect("/super/finance/profit-loss");
}
