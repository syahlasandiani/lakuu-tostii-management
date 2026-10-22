import { ModuleLayout } from "@/components/layout/module-layout";
import { financeTabs } from "@/config/navigation";

// Menu Laporan Keuangan: enam tab, semuanya memakai saringan bulan.
export default function FinanceLayout({ children }: LayoutProps<"/super/finance">) {
  return (
    <ModuleLayout label="Bagian laporan keuangan" tabs={financeTabs}>
      {children}
    </ModuleLayout>
  );
}
