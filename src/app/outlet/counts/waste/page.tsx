import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { OutletWaste } from "@/features/waste/components/outlet-waste";

export const metadata: Metadata = { title: "Barang Terbuang" };

export default function OutletWastePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OutletWaste />
    </Suspense>
  );
}
