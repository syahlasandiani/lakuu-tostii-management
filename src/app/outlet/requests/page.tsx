import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { OutletRequestList } from "@/features/requests/components/request-list";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listOutletRequests } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Permintaan Stok" };

async function Requests() {
  const user = await requirePageUser("outlet_admin");
  const rows = await listOutletRequests(db, user, todayKey());
  return <OutletRequestList rows={rows} />;
}

export default function OutletRequestsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Requests />
    </Suspense>
  );
}
