import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { ShipmentForm } from "@/features/shipments/components/shipment-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getShipmentFormOptions } from "@/server/services/shipment-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Kirim Barang" };

async function NewShipment() {
  const user = await requirePageUser("super_admin");
  const today = todayKey();
  const options = await getShipmentFormOptions(db, user, today);
  return <ShipmentForm options={options} initial={null} today={today} />;
}

export default function NewShipmentPage() {
  return (
    <>
      <PageHeader
        title="Kirim Barang"
        description="Dari Pusat ke outlet. Stok langsung berpindah setelah disimpan."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
        <NewShipment />
      </Suspense>
    </>
  );
}
