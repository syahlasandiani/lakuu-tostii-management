import { Suspense } from "react";
import type { Metadata } from "next";

import { ItemsView } from "@/features/master/components/items-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterItems } from "@/server/services/master-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Barang" };

async function MasterItems({
  searchParams,
}: {
  searchParams: PageProps<"/super/items">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const { q } = await searchParams;
  const today = todayKey();
  const data = await getMasterItems(db, user, today);
  return <ItemsView {...data} today={today} initialQuery={typeof q === "string" ? q : ""} />;
}

export default function MasterItemsPage({ searchParams }: PageProps<"/super/items">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MasterItems searchParams={searchParams} />
    </Suspense>
  );
}
