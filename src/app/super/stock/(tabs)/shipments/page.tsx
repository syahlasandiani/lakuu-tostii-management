import { Suspense } from "react";
import type { Metadata } from "next";

import { ShipmentList } from "@/features/shipments/components/shipment-list";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDeliveryTimes, listShipments } from "@/server/services/shipment-queries";
import { monthFromParam } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Pengiriman" };

async function Shipments({
  searchParams,
}: Pick<PageProps<"/super/stock/shipments">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const { month, from, to, label } = monthFromParam(params.month);
  const outlet = typeof params.outlet === "string" ? params.outlet : "";
  const filter = { from, to, toWarehouseId: outlet ? Number(outlet) : undefined };
  const [rows, deliveryTimes, outlets] = await Promise.all([
    listShipments(db, user, filter),
    getDeliveryTimes(db, user, filter),
    db.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return (
    <ShipmentList
      rows={rows}
      deliveryTimes={deliveryTimes}
      month={month}
      monthLabel={label}
      outlets={outlets}
      outlet={outlet}
    />
  );
}

export default function ShipmentsPage({ searchParams }: PageProps<"/super/stock/shipments">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Shipments searchParams={searchParams} />
    </Suspense>
  );
}
