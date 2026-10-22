import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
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
  // Pembelian yang sudah direimburse tidak bisa diubah.
  if (purchase.reimbursed) redirect(`/super/stock/purchases/${purchase.id}`);
  const today = todayKey();
  const options = await getPurchaseFormOptions(db, user, purchase.date);
  return (
    <PurchaseForm options={options} initial={purchase} currentUserId={user.userId} today={today} />
  );
}

export default function EditPurchasePage({
  params,
}: PageProps<"/super/stock/purchases/[id]/edit">) {
  return (
    <>
      <PageHeader title="Ubah Pembelian" description="Stok dihitung ulang sesuai isian baru." />
      <Suspense fallback={<PageSkeleton />}>
        <EditPurchase params={params} />
      </Suspense>
    </>
  );
}
