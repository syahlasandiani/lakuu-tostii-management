import { Suspense } from "react";
import type { Metadata } from "next";

import { EmployeeDetailOverview } from "@/features/payroll/components/employee-detail";

export const metadata: Metadata = { title: "Detail Karyawan" };

export default function EmployeeDetailPage(props: PageProps<"/super/master/employees/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <EmployeeDetailOverview {...props} />
    </Suspense>
  );
}
