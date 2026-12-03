import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { RequestDetail } from "@/features/requests/components/request-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getStockRequestDetail } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Rincian Permintaan" };

async function Detail({ params }: Pick<PageProps<"/super/stock/requests/[id]">, "params">) {
  const user = await requirePageUser("super_admin");
  const { id } = await params;
  const request = Number.isInteger(Number(id))
    ? await getStockRequestDetail(db, user, Number(id), todayKey())
    : null;
  if (!request) notFound();
  return <RequestDetail request={request} area="super" />;
}

export default function RequestPage({ params }: PageProps<"/super/stock/requests/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}
