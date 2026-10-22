import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { RevenueForm } from "@/features/revenue/components/revenue-form";
import { formatDateKey } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getRevenueSheet } from "@/server/dto/revenues";
import { allowedCountDates } from "@/server/services/counts";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Pemasukan" };

async function Revenue({ searchParams }: Pick<PageProps<"/outlet/revenue">, "searchParams">) {
  const user = await requirePageUser("outlet_admin");
  const { date: requested } = await searchParams;
  const dates = allowedCountDates();
  const date = typeof requested === "string" && dates.includes(requested) ? requested : dates[0];
  const sheet = await getRevenueSheet(db, user, date);
  return (
    <>
      <PageHeader
        title="Pemasukan"
        description={`${user.warehouseName} · ${formatDateKey(date)}`}
      />
      <RevenueForm key={date} today={dates[0]} {...sheet} />
    </>
  );
}

export default function OutletRevenuePage({ searchParams }: PageProps<"/outlet/revenue">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Revenue searchParams={searchParams} />
    </Suspense>
  );
}
