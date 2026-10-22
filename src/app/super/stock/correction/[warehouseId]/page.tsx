import { Suspense } from "react";
import type { Metadata } from "next";

import { CorrectionOverview } from "@/features/daily/components/correction-overview";

export const metadata: Metadata = { title: "Koreksi rekap stok" };

export default function CorrectionPage(props: PageProps<"/super/stock/correction/[warehouseId]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <CorrectionOverview {...props} />
    </Suspense>
  );
}
