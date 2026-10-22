import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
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
}: Pick<PageProps<"/super/finance/reimbursements">, "searchParams">) {
  const user = await requirePageUser("super_admin");
  const { month } = monthFromParam((await searchParams).month);
  const data = await getReimbursementMonth(db, user, month);
  return (
    <>
      <PageHeader
        title="Reimburse"
        description={`Pembelian ${data.label} per orang yang membayar dengan uang pribadi.`}
      >
        <MonthForm action="/super/finance/reimbursements" month={month} />
      </PageHeader>
      <ReimbursementBoard key={month} {...data} today={todayKey()} />
    </>
  );
}

export default function ReimbursementsPage({
  searchParams,
}: PageProps<"/super/finance/reimbursements">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reimbursements searchParams={searchParams} />
    </Suspense>
  );
}
