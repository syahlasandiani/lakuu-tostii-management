import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { PurchaseForm } from "@/features/purchases/components/purchase-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getPurchaseDetail, getPurchaseFormOptions } from "@/server/services/purchase-queries";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Ubah Pembelian" };

async function EditPurchase({
  params,
}: Pick<PageProps<"/super/stock/purchases/[id]/edit">, "params">) {
  const user = await requirePageUser("super_admin");
  const { id } = await params;
  const purchase = Number.isInteger(Number(id))
    ? await getPurchaseDetail(db, user, Number(id))
    : null;
  if (!purchase) notFound();
  const today = todayKey();
  const options = await getPurchaseFormOptions(db, user, purchase.date, purchase.id);
  return (
    <>
      <BackLink href={`/super/stock/purchases/${purchase.id}`}>Rincian pembelian</BackLink>
      <PageHeader title="Ubah Pembelian" />
      <PurchaseForm options={options} initial={purchase} today={today} />
    </>
  );
}

export default function EditPurchasePage({
  params,
}: PageProps<"/super/stock/purchases/[id]/edit">) {
  return (
    <>
      <Suspense fallback={<PageSkeleton />}>
        <EditPurchase params={params} />
      </Suspense>
    </>
  );
}
