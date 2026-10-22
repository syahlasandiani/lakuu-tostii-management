import { Suspense } from "react";
import type { Metadata } from "next";

import { EmployeeDetailOverview } from "@/features/payroll/components/employee-detail";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Detail Karyawan" };

export default function EmployeeDetailPage(props: PageProps<"/super/master/employees/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EmployeeDetailOverview {...props} />
    </Suspense>
  );
}
