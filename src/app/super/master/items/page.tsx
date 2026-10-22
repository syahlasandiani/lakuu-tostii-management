import { Suspense } from "react";
import type { Metadata } from "next";

import { ItemsView } from "@/features/master/components/items-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterItems } from "@/server/services/master-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Barang" };

async function MasterItems() {
  const user = await requirePageUser("super_admin");
  const today = todayKey();
  const data = await getMasterItems(db, user, today);
  return <ItemsView {...data} today={today} />;
}

export default function MasterItemsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MasterItems />
    </Suspense>
  );
}
