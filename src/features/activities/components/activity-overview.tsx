import { connection } from "next/server";
import { Ban, CalendarClock, PencilLine } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { warehouses } from "@/config/warehouses";
import { ActivityTable } from "@/features/activities/components/activity-table";
import { activityDataTypes, getDummyActivities } from "@/features/activities/data/dummy";
import { toDateKey } from "@/lib/format";

const DAY = 24 * 60 * 60 * 1000;

export async function ActivityOverview() {
  // Waktu tiap baris dihitung dari saat halaman diminta.
  await connection();
  const now = new Date();
  const activities = getDummyActivities(now);

  const todayKey = toDateKey(now);
  const weekAgoKey = toDateKey(new Date(now.getTime() - 6 * DAY));
  const today = activities.filter((activity) => activity.dateKey === todayKey);
  const thisWeek = activities.filter((activity) => activity.dateKey >= weekAgoKey);
  // Data yang nilainya diganti setelah dicatat: yang paling perlu diawasi pemilik.
  const corrected = thisWeek.filter((activity) => activity.action === "update").length;
  const declined = thisWeek.filter(
    (activity) => activity.action === "reject" || activity.action === "cancel",
  ).length;

  return (
    <>
      <PageHeader title="Activities" />
      <section aria-label="Ringkasan riwayat" className="grid grid-cols-3 gap-fib-1 sm:gap-fib-2">
        <StatCard
          dense
          label="Aktivitas hari ini"
          value={String(today.length)}
          icon={CalendarClock}
          footer={
            <p className="text-xs text-muted-foreground">
              Oleh {new Set(today.map((activity) => activity.user)).size} pengguna
            </p>
          }
        />
        <StatCard
          dense
          label="Data dikoreksi"
          value={String(corrected)}
          icon={PencilLine}
          footer={
            <p className="text-xs text-muted-foreground">
              Nilai diganti setelah dicatat, 7 hari terakhir
            </p>
          }
        />
        <StatCard
          dense
          label="Ditolak atau dibatalkan"
          value={String(declined)}
          icon={Ban}
          footer={
            <p className="text-xs text-muted-foreground">
              Pembelian dan pengiriman, 7 hari terakhir
            </p>
          }
        />
      </section>
      <ActivityTable
        activities={activities}
        warehouses={warehouses}
        dataTypes={activityDataTypes}
      />
    </>
  );
}

export function ActivitySkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-64 rounded-lg bg-black/5" />
      <div className="grid grid-cols-3 gap-fib-1 sm:gap-fib-2">
        {[1, 2, 3].map((key) => (
          <div key={key} className="h-32 rounded-xl bg-black/5" />
        ))}
      </div>
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
