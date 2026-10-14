import { Suspense } from "react";
import type { Metadata } from "next";

import { EmployeesView } from "@/features/master/components/employees-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterEmployees } from "@/server/services/master-queries";
import { todayKey } from "@/server/time";

export const metadata: Metadata = { title: "Karyawan" };

async function MasterEmployees() {
  const user = await requirePageUser("super_admin");
  const data = await getMasterEmployees(db, user);
  return <EmployeesView {...data} today={todayKey()} />;
}

export default function MasterEmployeesPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <MasterEmployees />
    </Suspense>
  );
}
