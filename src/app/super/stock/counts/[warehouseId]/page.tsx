import { Suspense } from "react";
import type { Metadata } from "next";

import { CorrectionOverview } from "@/features/daily/components/correction-overview";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Koreksi Rekap Stok" };

export default function OutletCountsCorrectionPage(
  props: PageProps<"/super/stock/counts/[warehouseId]">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CorrectionOverview {...props} />
    </Suspense>
  );
}
