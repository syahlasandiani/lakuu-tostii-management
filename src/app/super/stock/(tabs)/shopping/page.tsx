import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { ShoppingList } from "@/features/stock/components/shopping-list";

export const metadata: Metadata = { title: "Daftar Belanja" };

export default function ShoppingListPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ShoppingList />
    </Suspense>
  );
}
