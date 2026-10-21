import { Suspense } from "react";
import type { Metadata } from "next";

import { ItemImport } from "@/features/finance/components/item-import";
import { requirePageUser } from "@/server/auth/current-user";

export const metadata: Metadata = { title: "Impor Barang" };

async function Guarded() {
  await requirePageUser("super_admin");
  return <ItemImport />;
}

export default function ItemImportPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Guarded />
    </Suspense>
  );
}
