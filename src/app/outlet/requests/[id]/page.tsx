import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { RequestDetail } from "@/features/requests/components/request-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getOutletRequest } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Rincian Permintaan" };

async function Detail({ params, searchParams }: PageProps<"/outlet/requests/[id]">) {
  const user = await requirePageUser("outlet_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const request = Number.isInteger(Number(id))
    ? await getOutletRequest(db, user, Number(id), todayKey())
    : null;
  if (!request) notFound();
  return <RequestDetail request={request} area="outlet" justSaved={query.saved === "1"} />;
}

export default function OutletRequestPage(props: PageProps<"/outlet/requests/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail {...props} />
    </Suspense>
  );
}
