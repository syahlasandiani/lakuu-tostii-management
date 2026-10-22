import Link from "next/link";
import { CalendarOff, Check, Clock } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { HolidayButton } from "@/features/daily/components/holiday-button";
import { formatClock, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getIncomingToday } from "@/server/services/shipment-queries";
import { previousDateKey, todayKey, toDbDate } from "@/server/time";

type TaskStatus = "done" | "holiday" | "pending";

type Task = {
  title: string;
  description: string;
  status: TaskStatus;
  href: string;
};

// Satu tugas: lingkaran nomor (belum), centang (selesai), atau ikon libur.
function TaskCard({ task, number }: { task: Task; number: number }) {
  const finished = task.status !== "pending";
  return (
    <li
      className={cn(
        cardClass,
        "flex items-center gap-fib-2 p-fib-2 sm:p-fib-3",
        finished && "bg-primary-soft/40",
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
          task.status === "done" && "bg-emerald-100 text-emerald-700",
          task.status === "holiday" && "bg-zinc-100 text-zinc-700",
          task.status === "pending" && "bg-primary text-primary-foreground",
        )}
        aria-hidden
      >
        {task.status === "done" ? (
          <Check className="size-5" />
        ) : task.status === "holiday" ? (
          <CalendarOff className="size-5" />
        ) : (
          number
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold">{task.title}</span>
        <span className="text-sm text-muted-foreground">{task.description}</span>
      </span>
      <Button asChild variant={finished ? "outline" : "default"} className="h-11 shrink-0 px-fib-3">
        <Link href={task.href} aria-label={`${finished ? "Lihat" : "Isi"} ${task.title}`}>
          {finished ? "Lihat" : "Isi"}
        </Link>
      </Button>
    </li>
  );
}

// Satu pengingat untuk semua laporan kemarin yang belum dikirim (masih bisa diisi hari ini).
function LateReminder({ tasks }: { tasks: { href: string; title: string }[] }) {
  if (tasks.length === 0) return null;
  return (
    <div className="flex items-start gap-fib-1 rounded-lg bg-amber-50 p-fib-2 text-sm text-amber-800">
      <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        Laporan kemarin belum dikirim:{" "}
        {tasks.map((task, index) => (
          <span key={task.href}>
            {index > 0 ? " dan " : ""}
            <Link href={task.href} className="font-medium underline underline-offset-2">
              {task.title}
            </Link>
          </span>
        ))}
        . Masih bisa diisi hari ini.
      </p>
    </div>
  );
}

// Dashboard karyawan (spesifikasi 5.4): tiga tugas hari ini dan barang yang masuk hari ini.
export async function OutletHome() {
  const user = await requirePageUser("outlet_admin");
  const warehouseId = user.warehouseId!;
  const today = todayKey();
  const date = toDbDate(today);
  const yesterday = previousDateKey(today);
  const employee = await db.employee.findUnique({
    where: { userId: user.userId },
    select: { id: true },
  });
  const [
    session,
    filledItems,
    yesterdaySession,
    revenueRows,
    yesterdayRevenue,
    attendance,
    incoming,
  ] = await Promise.all([
    db.countSession.findUnique({
      where: { date_warehouseId_type: { date, warehouseId, type: "daily" } },
      select: { status: true, noChange: true },
    }),
    db.stockCount.count({ where: { date, warehouseId, type: "daily" } }),
    db.countSession.findUnique({
      where: {
        date_warehouseId_type: { date: toDbDate(yesterday), warehouseId, type: "daily" },
      },
      select: { status: true },
    }),
    db.dailyRevenue.count({ where: { date, warehouseId } }),
    db.dailyRevenue.count({ where: { date: toDbDate(yesterday), warehouseId } }),
    employee
      ? db.attendance.findUnique({
          where: { employeeId_date: { employeeId: employee.id, date } },
          select: { checkInAt: true, checkOutAt: true },
        })
      : null,
    // Jumlah saja; admin outlet tidak menerima harga.
    getIncomingToday(db, warehouseId, today),
  ]);
  const holiday = session?.status === "holiday";

  const tasks: Task[] = [
    {
      title: "Absensi saya",
      href: "/outlet/attendance",
      status: attendance?.checkOutAt ? "done" : "pending",
      description: attendance?.checkOutAt
        ? `Masuk ${formatClock(attendance.checkInAt)}, pulang ${formatClock(attendance.checkOutAt)}.`
        : attendance
          ? `Sudah absen masuk pukul ${formatClock(attendance.checkInAt)}. Jangan lupa absen pulang.`
          : "Tekan Absen masuk saat datang dan Absen pulang saat selesai.",
    },
    {
      title: "Rekap Stok",
      href: "/outlet/count",
      status: holiday ? "holiday" : session ? "done" : "pending",
      description: holiday
        ? "Hari ini libur."
        : session
          ? session.noChange
            ? "Sudah dikirim, tanpa perubahan."
            : `Sudah dikirim, ${filledItems} barang diisi.`
          : "Isi sisa barang yang terpakai hari ini. Cukup satu orang per cabang.",
    },
    {
      title: "Laporan Pemasukan",
      href: "/outlet/revenue",
      status: holiday ? "holiday" : revenueRows > 0 ? "done" : "pending",
      description: holiday
        ? "Hari ini libur."
        : revenueRows > 0
          ? "Sudah dikirim."
          : "Salin total tunai dan QRIS dari laporan kasir. Cukup satu orang per cabang.",
    },
  ];
  const doneCount = tasks.filter((task) => task.status !== "pending").length;

  return (
    <>
      <PageHeader
        title={`Halo, ${user.name}`}
        description={
          doneCount === tasks.length
            ? "Semua tugas hari ini sudah selesai. Terima kasih!"
            : `Ada ${tasks.length} tugas hari ini, ${doneCount} sudah selesai.`
        }
      />
      <div
        className="h-2 overflow-hidden rounded-full bg-primary-soft"
        role="progressbar"
        aria-label="Kemajuan tugas hari ini"
        aria-valuemin={0}
        aria-valuemax={tasks.length}
        aria-valuenow={doneCount}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${(doneCount / tasks.length) * 100}%` }}
        />
      </div>

      <LateReminder
        tasks={[
          ...(yesterdaySession
            ? []
            : [{ href: `/outlet/count?date=${yesterday}`, title: "Rekap Stok" }]),
          ...(yesterdaySession?.status === "holiday" || yesterdayRevenue > 0
            ? []
            : [{ href: `/outlet/revenue?date=${yesterday}`, title: "Laporan Pemasukan" }]),
        ]}
      />

      <section aria-label="Tugas hari ini" className="flex flex-col gap-fib-2">
        <h2 className="text-lg">Tugas hari ini</h2>
        <ol className="flex flex-col gap-fib-2">
          {tasks.map((task, index) => (
            <TaskCard key={task.href} task={task} number={index + 1} />
          ))}
        </ol>
      </section>

      {session || revenueRows > 0 ? null : (
        <SectionCard>
          <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              Cabang tidak buka hari ini? Tandai libur supaya rekap stok dan pemasukan tidak perlu
              diisi.
            </p>
            <HolidayButton
              outletName={user.warehouseName ?? "Outlet"}
              date={today}
              label="Hari ini libur"
            />
          </div>
        </SectionCard>
      )}

      <SectionCard title="Barang masuk hari ini">
        {incoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada barang masuk hari ini.</p>
        ) : (
          <ul className="flex flex-col">
            {incoming.map((line) => (
              <li
                key={line.name}
                className="flex justify-between gap-fib-2 border-b py-fib-1 text-sm last:border-0"
              >
                <span>{line.name}</span>
                <span className="font-medium tabular-nums">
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
