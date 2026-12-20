import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ShipmentDetail } from "@/features/shipments/components/shipment-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShipmentDetail } from "@/server/services/shipment-queries";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Rincian Pengiriman" };

async function Detail({ params, searchParams }: PageProps<"/super/stock/shipments/[id]">) {
  const user = await requirePageUser("super_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const shipment = Number.isInteger(Number(id))
    ? await getShipmentDetail(db, user, Number(id))
    : null;
  if (!shipment) notFound();
  const flash =
    query.saved === "approved"
      ? "Permintaan disetujui, kiriman disiapkan."
      : query.saved === "1"
        ? "Kiriman disiapkan."
        : query.saved === "updated"
          ? "Perubahan tersimpan."
          : null;
  return <ShipmentDetail shipment={shipment} flash={flash} senderName={user.name} />;
}

export default function ShipmentDetailPage(props: PageProps<"/super/stock/shipments/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail {...props} />
    </Suspense>
  );
}
