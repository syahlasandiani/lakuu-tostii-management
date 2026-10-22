import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ShipmentDetail } from "@/features/shipments/components/shipment-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShipmentDetail } from "@/server/services/shipment-queries";

export const metadata: Metadata = { title: "Detail pengiriman" };

async function Detail({ params, searchParams }: PageProps<"/super/stock/shipments/[id]">) {
  const user = await requirePageUser("super_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const shipment = Number.isInteger(Number(id))
    ? await getShipmentDetail(db, user, Number(id))
    : null;
  if (!shipment) notFound();
  return <ShipmentDetail shipment={shipment} justSaved={query.saved === "1"} />;
}

export default function ShipmentDetailPage(props: PageProps<"/super/stock/shipments/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Detail {...props} />
    </Suspense>
  );
}
