import { Suspense } from "react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { AttendancePanel } from "@/features/attendance/components/attendance-form";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAttendanceSheet } from "@/server/dto/attendance";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata: Metadata = { title: "Absensi" };

async function Attendance() {
  const user = await requirePageUser("outlet_admin");
  const sheet = await getAttendanceSheet(db, user);
  return (
    <>
      <PageHeader title="Absensi" description={user.name} />
      <AttendancePanel {...sheet} />
    </>
  );
}

export default function OutletAttendancePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Attendance />
    </Suspense>
  );
}
