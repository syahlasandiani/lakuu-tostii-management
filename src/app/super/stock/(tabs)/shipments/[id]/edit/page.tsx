import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { ShipmentForm } from "@/features/shipments/components/shipment-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShipmentDetail, getShipmentFormOptions } from "@/server/services/shipment-queries";
import { getRequestForShipment } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Ubah Pengiriman" };

async function EditShipment({
  params,
}: Pick<PageProps<"/super/stock/shipments/[id]/edit">, "params">) {
  const user = await requirePageUser("super_admin");
  const { id } = await params;
  const shipment = Number.isInteger(Number(id))
    ? await getShipmentDetail(db, user, Number(id))
    : null;
  if (!shipment) notFound();
  // Hanya kiriman yang masih disiapkan yang bisa diubah; kiriman dari pembelian diubah lewat
  // pembeliannya. Selain itu kembali ke rinciannya.
  if (shipment.status !== "prepared" || shipment.purchaseId !== null)
    redirect(`/super/stock/shipments/${shipment.id}`);
  const today = todayKey();
  // Kiriman dari permintaan: outlet tujuannya terkunci dan jumlah yang diminta tetap terlihat.
  const [options, request] = await Promise.all([
    getShipmentFormOptions(db, user, today),
    shipment.request
      ? getRequestForShipment(db, user, shipment.request.id, { approved: true })
      : null,
  ]);
  return (
    <>
      <BackLink href={`/super/stock/shipments/${shipment.id}`}>Rincian pengiriman</BackLink>
      <PageHeader title="Ubah Pengiriman" />
      <ShipmentForm options={options} initial={shipment} today={today} request={request} />
    </>
  );
}

export default function EditShipmentPage({
  params,
}: PageProps<"/super/stock/shipments/[id]/edit">) {
  return (
    <>
      <Suspense fallback={<PageSkeleton />}>
        <EditShipment params={params} />
      </Suspense>
    </>
  );
}
