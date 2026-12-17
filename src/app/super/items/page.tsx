import { Suspense } from "react";
import type { Metadata } from "next";

import { ItemsView } from "@/features/master/components/items-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterItems } from "@/server/services/master-queries";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Barang" };

async function MasterItems({
  searchParams,
}: {
  searchParams: PageProps<"/super/items">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const { q, category, status } = await searchParams;
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const data = await getMasterItems(db, user);
  return (
    <ItemsView
      {...data}
      initialQuery={text(q)}
      initialCategory={text(category) || "all"}
      initialStatus={["active", "inactive", "all"].includes(text(status)) ? text(status) : "active"}
    />
  );
}

export default function MasterItemsPage({ searchParams }: PageProps<"/super/items">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MasterItems searchParams={searchParams} />
    </Suspense>
  );
}
