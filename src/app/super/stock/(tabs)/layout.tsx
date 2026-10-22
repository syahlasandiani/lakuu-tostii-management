import { ModuleLayout } from "@/components/layout/module-layout";
import { stockTabs } from "@/config/navigation";

// Menu Stok: tab Stok, Pembelian, dan Pengiriman. Koreksi rekap stok dan stok awal berada di luar
// grup ini sehingga tampil tanpa tab.
export default function StockTabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModuleLayout label="Bagian stok" tabs={stockTabs}>
      {children}
    </ModuleLayout>
  );
}
