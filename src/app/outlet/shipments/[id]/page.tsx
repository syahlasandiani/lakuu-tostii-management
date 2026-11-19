import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { IncomingShipmentView } from "@/features/shipments/components/incoming-shipments";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getIncomingShipment } from "@/server/services/shipment-queries";

export const metadata: Metadata = { title: "Periksa Kiriman" };

async function Detail({ params }: Pick<PageProps<"/outlet/shipments/[id]">, "params">) {
  const user = await requirePageUser("outlet_admin");
  const { id } = await params;
  const shipment = Number.isInteger(Number(id))
    ? await getIncomingShipment(db, user, Number(id))
    : null;
  if (!shipment) notFound();
  return <IncomingShipmentView shipment={shipment} />;
}

export default function OutletShipmentPage({ params }: PageProps<"/outlet/shipments/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}
