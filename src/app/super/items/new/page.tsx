import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { ItemCreateForm } from "@/features/master/components/item-create-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getItemFormOptions } from "@/server/services/master-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Tambah Barang" };

async function NewItem() {
  const user = await requirePageUser("super_admin");
  const options = await getItemFormOptions(db, user);
  return <ItemCreateForm {...options} today={todayKey()} />;
}

export default function NewItemPage() {
  return (
    <>
      <BackLink href="/super/items">Semua barang</BackLink>
      <PageHeader title="Tambah Barang" />
      <Suspense fallback={<PageSkeleton />}>
        <NewItem />
      </Suspense>
    </>
  );
}
