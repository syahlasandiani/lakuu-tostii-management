import { Suspense } from "react";
import type { Metadata } from "next";

import { OutletsView } from "@/features/master/components/outlets-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Outlet" };

async function Outlets() {
  await requirePageUser("super_admin");
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      latitude: true,
      longitude: true,
      geofenceRadius: true,
      business: { select: { name: true } },
    },
  });
  return (
    <OutletsView
      outlets={outlets.map((outlet) => ({
        id: outlet.id,
        name: outlet.name,
        business: outlet.business?.name ?? "",
        latitude: outlet.latitude?.toNumber() ?? null,
        longitude: outlet.longitude?.toNumber() ?? null,
        radius: outlet.geofenceRadius,
      }))}
    />
  );
}

export default function OutletsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Outlets />
    </Suspense>
  );
}
