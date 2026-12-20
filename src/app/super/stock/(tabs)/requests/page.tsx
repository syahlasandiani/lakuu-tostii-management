import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { SuperRequestList } from "@/features/requests/components/request-list";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listPendingRequests } from "@/server/services/stock-request-queries";

export const metadata: Metadata = { title: "Permintaan" };

async function Requests({
  searchParams,
}: Pick<PageProps<"/super/stock/requests">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const outlet = typeof params.outlet === "string" ? params.outlet : "";
  const [pending, outlets] = await Promise.all([
    listPendingRequests(db, user, {
      warehouseId: Number(outlet) > 0 ? Number(outlet) : undefined,
    }),
    db.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);
  return <SuperRequestList pending={pending} outlets={outlets} outlet={outlet} />;
}

export default function RequestsPage({ searchParams }: PageProps<"/super/stock/requests">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Requests searchParams={searchParams} />
    </Suspense>
  );
}
