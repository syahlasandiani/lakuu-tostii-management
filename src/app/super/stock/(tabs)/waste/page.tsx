import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { SuperWaste } from "@/features/waste/components/super-waste";

export const metadata: Metadata = { title: "Barang Terbuang" };

export default function SuperWastePage({ searchParams }: PageProps<"/super/stock/waste">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SuperWaste searchParams={searchParams} />
    </Suspense>
  );
}
