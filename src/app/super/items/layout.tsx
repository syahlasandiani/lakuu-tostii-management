import { ModuleLayout } from "@/components/layout/module-layout";
import { itemTabs } from "@/config/navigation";

// Menu Barang: tab Barang, Kategori, dan Impor Excel.
export default function ItemsLayout({ children }: LayoutProps<"/super/items">) {
  return (
    <ModuleLayout label="Bagian barang" tabs={itemTabs}>
      {children}
    </ModuleLayout>
  );
}
