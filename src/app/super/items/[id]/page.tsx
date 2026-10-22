import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ItemDetail } from "@/features/master/components/item-detail";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterItem } from "@/server/services/master-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Rincian barang" };

async function Detail({ params }: Pick<PageProps<"/super/items/[id]">, "params">) {
  const user = await requirePageUser("super_admin");
  const { id } = await params;
  const today = todayKey();
  const detail = Number.isInteger(Number(id))
    ? await getMasterItem(db, user, Number(id), today)
    : null;
  if (!detail) notFound();
  return <ItemDetail detail={detail} today={today} />;
}

export default function ItemDetailPage({ params }: PageProps<"/super/items/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Detail params={params} />
    </Suspense>
  );
}
