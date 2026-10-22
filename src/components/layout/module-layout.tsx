import { Suspense } from "react";

import { ModuleTabList, ModuleTabs } from "@/components/layout/module-tabs";
import type { TabItem } from "@/config/navigation";

// Kerangka menu yang punya beberapa tab: deretan tab di atas, halaman tab di bawahnya.
// Alamat halaman dibaca di browser; halaman beralamat dinamis membutuhkan batas Suspense.
export function ModuleLayout({
  label,
  tabs,
  children,
}: {
  label: string;
  tabs: TabItem[];
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={<ModuleTabList label={label} tabs={tabs} pathname={null} />}>
        <ModuleTabs label={label} tabs={tabs} />
      </Suspense>
      {children}
    </>
  );
}
