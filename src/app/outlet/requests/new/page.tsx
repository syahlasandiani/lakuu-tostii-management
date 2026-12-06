import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { RequestForm } from "@/features/requests/components/request-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getRequestFormOptions } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Minta Barang" };

async function NewRequest() {
  const user = await requirePageUser("outlet_admin");
  const today = todayKey();
  const items = await getRequestFormOptions(db, user, today);
  return (
    <RequestForm
      items={items}
      outlet={user.warehouseName ?? "outlet"}
      today={today}
      requester={user.name}
    />
  );
}

export default function NewRequestPage() {
  return (
    <>
      <BackLink href="/outlet/requests">Semua permintaan</BackLink>
      <PageHeader title="Minta Barang dari Pusat" />
      <Suspense fallback={<PageSkeleton />}>
        <NewRequest />
      </Suspense>
    </>
  );
}
