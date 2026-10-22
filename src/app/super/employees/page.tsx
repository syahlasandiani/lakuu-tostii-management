import { Suspense } from "react";
import type { Metadata } from "next";

import { EmployeesView } from "@/features/master/components/employees-view";
import { OutletsView } from "@/features/master/components/outlets-view";
import { PayRateSection } from "@/features/payroll/components/pay-rate-section";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getMasterEmployees } from "@/server/services/master-queries";
import { listPayRates } from "@/server/services/payroll";
import { todayKey } from "@/server/time";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Karyawan" };

// Karyawan dan akun, tarif gaji, akun super admin, serta lokasi outlet untuk absensi.
async function Employees() {
  const user = await requirePageUser("super_admin");
  const today = todayKey();
  const [data, rates, outlets] = await Promise.all([
    getMasterEmployees(db, user),
    listPayRates(db, user),
    db.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        geofenceRadius: true,
        business: { select: { name: true } },
      },
    }),
  ]);
  return (
    <>
      <EmployeesView {...data} currentUserId={user.userId} today={today} />
      <PayRateSection rates={rates} today={today} />
      <OutletsView
        outlets={outlets.map((outlet) => ({
          id: outlet.id,
          name: outlet.name,
          business: outlet.business?.name ?? "",
          latitude: outlet.latitude?.toNumber() ?? null,
          longitude: outlet.longitude?.toNumber() ?? null,
          radius: outlet.geofenceRadius,
        }))}
      />
    </>
  );
}

export default function EmployeesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Employees />
    </Suspense>
  );
}
