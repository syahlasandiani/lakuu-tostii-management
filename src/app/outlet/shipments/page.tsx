import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { IncomingShipmentList } from "@/features/shipments/components/incoming-shipments";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listIncomingShipments } from "@/server/services/shipment-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Kiriman Masuk" };

async function Incoming() {
  const user = await requirePageUser("outlet_admin");
  const rows = await listIncomingShipments(db, user, todayKey());
  return <IncomingShipmentList rows={rows} />;
}

export default function OutletShipmentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Incoming />
    </Suspense>
  );
}
