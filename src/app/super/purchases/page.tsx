import { Suspense } from "react";
import type { Metadata } from "next";

import { PurchaseList } from "@/features/purchases/components/purchase-list";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listPurchases } from "@/server/services/purchase-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Pembelian" };

const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

async function Purchases({ searchParams }: Pick<PageProps<"/super/purchases">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const month =
    typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : todayKey().slice(0, 7);
  const payer = typeof params.payer === "string" ? params.payer : "";

  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const [rows, payers] = await Promise.all([
    listPurchases(db, user, {
      from: `${month}-01`,
      to: `${month}-${String(lastDay).padStart(2, "0")}`,
      paidById: payer ? Number(payer) : undefined,
    }),
    db.user.findMany({
      where: { role: "super_admin" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <PurchaseList
      rows={rows}
      month={month}
      monthLabel={monthFormatter.format(new Date(`${month}-01T00:00:00.000Z`))}
      payers={payers}
      payer={payer}
    />
  );
}

export default function PurchasesPage({ searchParams }: PageProps<"/super/purchases">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Purchases searchParams={searchParams} />
    </Suspense>
  );
}
