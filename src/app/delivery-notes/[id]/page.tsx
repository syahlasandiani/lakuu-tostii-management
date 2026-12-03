import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DeliveryNote } from "@/features/shipments/components/delivery-note";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getDeliveryNote } from "@/server/services/shipment-queries";

export const metadata: Metadata = { title: "Surat Jalan" };

// Di luar tata letak /super dan /outlet (tanpa sidebar), supaya yang tercetak hanya suratnya.
// Super Admin membuka semua kiriman; admin outlet hanya kiriman ke outletnya sendiri.
async function Note({ params }: Pick<PageProps<"/delivery-notes/[id]">, "params">) {
  const user = await requirePageUser();
  const { id } = await params;
  const note = Number.isInteger(Number(id)) ? await getDeliveryNote(db, user, Number(id)) : null;
  if (!note) notFound();
  const back =
    user.role === "super_admin"
      ? `/super/stock/shipments/${note.id}`
      : `/outlet/shipments/${note.id}`;
  return <DeliveryNote note={note} back={back} />;
}

export default function DeliveryNotePage({ params }: PageProps<"/delivery-notes/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Note params={params} />
    </Suspense>
  );
}
