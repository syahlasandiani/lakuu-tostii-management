import { Suspense } from "react";
import { redirect } from "next/navigation";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";

// Menu Rekap Stok › Rekap Outlet: langsung membuka outlet pertama pada laporan terakhirnya.
export default function CountsIndexPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OpenFirstOutlet />
    </Suspense>
  );
}

async function OpenFirstOutlet(): Promise<null> {
  await requirePageUser("super_admin");
  const outlet = await db.warehouse.findFirst({
    where: { type: "outlet" },
    orderBy: { name: "asc" },
    select: { id: true },
  });
  redirect(outlet ? `/super/stock/counts/${outlet.id}` : "/super/stock");
}
