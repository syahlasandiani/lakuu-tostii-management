import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PurchaseDetail } from "@/features/purchases/components/purchase-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getPurchaseDetail } from "@/server/services/purchase-queries";

export const metadata: Metadata = { title: "Detail pembelian" };

async function Detail({ params, searchParams }: PageProps<"/super/stock/purchases/[id]">) {
  const user = await requirePageUser("super_admin");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const purchase = Number.isInteger(Number(id))
    ? await getPurchaseDetail(db, user, Number(id))
    : null;
  if (!purchase) notFound();
  return <PurchaseDetail purchase={purchase} justSaved={query.saved === "1"} />;
}

export default function PurchaseDetailPage(props: PageProps<"/super/stock/purchases/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Detail {...props} />
    </Suspense>
  );
}
