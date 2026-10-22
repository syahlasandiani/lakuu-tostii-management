import { Suspense } from "react";
import type { Metadata } from "next";

import { ItemImport } from "@/features/finance/components/item-import";
import { requirePageUser } from "@/server/auth/current-user";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Impor Barang" };

async function Guarded() {
  await requirePageUser("super_admin");
  return <ItemImport today={todayKey()} />;
}

export default function ItemImportPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Guarded />
    </Suspense>
  );
}
