import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { ShipmentForm } from "@/features/shipments/components/shipment-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShipmentFormOptions } from "@/server/services/shipment-queries";
import { getRequestForShipment } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Siapkan Kiriman" };

// ?request=ID: kiriman untuk memenuhi permintaan outlet yang masih menunggu.
async function NewShipment({
  searchParams,
}: Pick<PageProps<"/super/stock/shipments/new">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const { request: param } = await searchParams;
  const requestId =
    typeof param === "string" && Number.isInteger(Number(param)) && Number(param) > 0
      ? Number(param)
      : null;
  const today = todayKey();
  const [options, request] = await Promise.all([
    getShipmentFormOptions(db, user, today),
    requestId ? getRequestForShipment(db, user, requestId) : null,
  ]);
  if (requestId && !request) notFound();
  return (
    <>
      <BackLink href={request ? `/super/stock/requests/${request.id}` : "/super/stock/shipments"}>
        {request ? `Permintaan ${request.number}` : "Semua kiriman"}
      </BackLink>
      <PageHeader title={request ? "Setujui dan Siapkan" : "Siapkan Kiriman"} />
      <ShipmentForm options={options} initial={null} today={today} request={request} />
    </>
  );
}

export default function NewShipmentPage({ searchParams }: PageProps<"/super/stock/shipments/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewShipment searchParams={searchParams} />
    </Suspense>
  );
}
