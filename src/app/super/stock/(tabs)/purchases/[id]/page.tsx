import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PurchaseDetail } from "@/features/purchases/components/purchase-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getPurchaseDetail } from "@/server/services/purchase-queries";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Rincian Pembelian" };

async function Detail({ params, searchParams }: PageProps<"/super/stock/purchases/[id]">) {
  const user = await requirePageUser("super_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const purchase = Number.isInteger(Number(id))
    ? await getPurchaseDetail(db, user, Number(id))
    : null;
  if (!purchase) notFound();
  const flash =
    query.saved === "updated"
      ? "Perubahan tersimpan."
      : query.saved === "1"
        ? "Pembelian tersimpan."
        : null;
  return <PurchaseDetail purchase={purchase} flash={flash} />;
}

export default function PurchaseDetailPage(props: PageProps<"/super/stock/purchases/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail {...props} />
    </Suspense>
  );
}
