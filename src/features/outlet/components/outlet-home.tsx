import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  Clock,
  Package,
  UserCheck,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { formatLongDate, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getIncomingToday } from "@/server/services/shipment-queries";
import { previousDateKey, todayKey, toDbDate } from "@/server/time";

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

// Pengingat isian kemarin yang belum dikirim (masih bisa diisi sebagai isian terlambat).
function LateReminder({ href, task }: { href: string; task: string }) {
  return (
    <Link
      href={href}
      className="flex items-start gap-fib-1 rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-800 transition-colors hover:bg-amber-100"
    >
      <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{task} kemarin belum dikirim. Masih bisa diisi hari ini sebagai isian terlambat.</span>
    </Link>
  );
}

// Beranda admin outlet: tiga tugas hari ini beserta statusnya.
export async function OutletHome() {
  const user = await requirePageUser("outlet_admin");
  const today = todayKey();
  const date = toDbDate(today);
  const yesterday = previousDateKey(today);
  const employee = await db.employee.findUnique({
    where: { userId: user.userId },
    select: { id: true },
  });
  const attendanceOn = (key: string) =>
    employee
      ? db.attendance.count({ where: { employeeId: employee.id, date: toDbDate(key) } })
      : Promise.resolve(0);
  const [session, yesterdaySession, revenueRows, yesterdayRevenue, attendanceToday, incoming] =
    await Promise.all([
      db.countSession.findUnique({
        where: { date_warehouseId_type: { date, warehouseId: user.warehouseId!, type: "daily" } },
        select: { status: true },
      }),
      db.countSession.findUnique({
        where: {
          date_warehouseId_type: {
            date: toDbDate(yesterday),
            warehouseId: user.warehouseId!,
            type: "daily",
          },
        },
        select: { status: true },
      }),
      db.dailyRevenue.count({ where: { date, warehouseId: user.warehouseId! } }),
      db.dailyRevenue.count({
        where: { date: toDbDate(yesterday), warehouseId: user.warehouseId! },
      }),
      attendanceOn(today),
      // Jumlah saja; admin outlet tidak menerima harga.
      getIncomingToday(db, user.warehouseId!, today),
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
      {yesterdaySession ? null : (
        <LateReminder href={`/outlet/count?date=${yesterday}`} task="Cek Stok" />
      )}
      {yesterdaySession?.status === "holiday" || yesterdayRevenue > 0 ? null : (
        <LateReminder href={`/outlet/revenue?date=${yesterday}`} task="Pemasukan" />
      )}
      <section aria-label="Tugas hari ini" className="grid gap-fib-2 md:grid-cols-3">
        <TaskCard
          title="Cek Stok"
          status={countStatus}
          href="/outlet/count"
          icon={ClipboardCheck}
        />
        <TaskCard title="Pemasukan" status={revenueStatus} href="/outlet/revenue" icon={Wallet} />
        <TaskCard
          title="Absensi"
          status={attendanceToday > 0 ? "done" : "pending"}
          href="/outlet/attendance"
          icon={UserCheck}
        />
      </section>
      <SectionCard
        title="Barang masuk hari ini"
        action={
          <Link
            href="/outlet/stock"
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <Package className="size-4" aria-hidden />
            Lihat stok outlet
          </Link>
        }
      >
        {incoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada kiriman dari Pusat hari ini.</p>
        ) : (
          <ul className="flex flex-col">
            {incoming.map((line) => (
              <li
                key={line.name}
                className="flex justify-between gap-fib-2 border-b py-fib-1 text-sm last:border-0"
              >
                <span>{line.name}</span>
                <span className="font-medium">
                  {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
