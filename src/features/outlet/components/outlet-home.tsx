import Link from "next/link";
import { ArrowRight, ClipboardCheck, Wallet, type LucideIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass } from "@/components/shared/section-card";
import { formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { todayKey, toDbDate } from "@/server/time";

type TaskStatus = "done" | "holiday" | "pending";

const statusStyle: Record<TaskStatus, { label: string; className: string }> = {
  done: { label: "Selesai", className: "bg-emerald-50 text-emerald-700" },
  holiday: { label: "Libur", className: "bg-zinc-100 text-zinc-700" },
  pending: { label: "Belum diisi", className: "bg-zinc-100 text-zinc-700" },
};

function TaskCard({
  title,
  status,
  href,
  icon: Icon,
}: {
  title: string;
  status: TaskStatus;
  href: string;
  icon: LucideIcon;
}) {
  const style = statusStyle[status];
  return (
    <Link
      href={href}
      className={cn(
        cardClass,
        "flex items-center gap-fib-2 p-fib-3 transition-shadow hover:shadow-md",
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="flex flex-1 flex-col gap-1">
        <span className="font-semibold">{title}</span>
        <span
          className={cn(
            "inline-flex h-7 w-fit items-center rounded-full px-fib-2 text-xs font-medium",
            style.className,
          )}
        >
          {style.label}
        </span>
      </span>
      <ArrowRight className="size-5 text-muted-foreground" aria-hidden />
    </Link>
  );
}

// Beranda admin outlet: dua tugas hari ini beserta statusnya.
export async function OutletHome() {
  const user = await requirePageUser("outlet_admin");
  const date = toDbDate(todayKey());
  const [session, revenueRows] = await Promise.all([
    db.countSession.findUnique({
      where: { date_warehouseId_type: { date, warehouseId: user.warehouseId!, type: "daily" } },
      select: { status: true },
    }),
    db.dailyRevenue.count({ where: { date, businessId: user.businessId! } }),
  ]);
  const countStatus: TaskStatus = session
    ? session.status === "holiday"
      ? "holiday"
      : "done"
    : "pending";
  const revenueStatus: TaskStatus =
    session?.status === "holiday" ? "holiday" : revenueRows > 0 ? "done" : "pending";

  return (
    <>
      <PageHeader title={`Halo, ${user.name}`} description={formatLongDate(new Date())} />
      <section aria-label="Tugas hari ini" className="grid gap-fib-2 md:grid-cols-2">
        <TaskCard
          title="Cek Stok"
          status={countStatus}
          href="/outlet/count"
          icon={ClipboardCheck}
        />
        <TaskCard title="Pemasukan" status={revenueStatus} href="/outlet/revenue" icon={Wallet} />
      </section>
    </>
  );
}
