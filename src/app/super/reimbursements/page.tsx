import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { FinanceTabs } from "@/features/finance/components/finance-tabs";
import { MonthForm } from "@/features/finance/components/month-form";
import { ReimbursementBoard } from "@/features/finance/components/reimbursement-board";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getReimbursementMonth } from "@/server/services/reimbursements";
import { monthFromParam, todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Reimburse" };

async function Reimbursements({
  searchParams,
}: Pick<PageProps<"/super/reimbursements">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const { month } = monthFromParam((await searchParams).month);
  const data = await getReimbursementMonth(db, user, month);
  return (
    <>
      <PageHeader title="Laporan Keuangan" description={`Reimburse · ${data.label}`} />
      <FinanceTabs active="/super/reimbursements" month={month} />
      <MonthForm action="/super/reimbursements" month={month} />
      <ReimbursementBoard key={month} {...data} today={todayKey()} />
    </>
  );
}

export default function ReimbursementsPage({ searchParams }: PageProps<"/super/reimbursements">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reimbursements searchParams={searchParams} />
    </Suspense>
  );
}
