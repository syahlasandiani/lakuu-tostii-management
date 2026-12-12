import Link from "next/link";
import { ClipboardCheck, Clock, Truck, type LucideIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { TodayPill } from "@/components/shared/today-pill";
import { Button } from "@/components/ui/button";
import { HolidayButton } from "@/features/daily/components/holiday-button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { countStatus, DAILY_DEADLINE } from "@/lib/count-status";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listIncomingShipments } from "@/server/services/shipment-queries";
import { clockKey, previousDateKey, todayKey, toDbDate } from "@/server/time";

type Task = {
  title: string;
  icon: LucideIcon;
  description: string;
  status: { tone: StatusTone; label: string };
  finished: boolean;
  href: string;
  // Kata kerja tombol selama tugas belum selesai (misalnya "Periksa" untuk kiriman).
  action: string;
};

// Satu kartu tugas: ikon dan status, judul, keterangan singkat, lalu satu tombol di bawah.
function TaskCard({ task }: { task: Task }) {
  const Icon = task.icon;
  return (
    <article className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-3")}>
      <div className="flex items-center justify-between gap-fib-2">
        <span className="flex size-11 items-center justify-center rounded-full bg-latte text-latte-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <StatusBadge tone={task.status.tone} label={task.status.label} />
      </div>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-semibold">{task.title}</h2>
        <p className="text-sm text-muted-foreground">{task.description}</p>
      </div>
      <Button
        asChild
        variant={task.finished ? "outline" : "default"}
        className="mt-auto h-11 w-full"
      >
        <Link
          href={task.href}
          aria-label={`${task.finished ? "Lihat" : task.action} ${task.title}`}
        >
          {task.finished ? "Lihat" : task.action}
        </Link>
      </Button>
    </article>
  );
}

// Satu pengingat untuk semua laporan kemarin yang belum dikirim (masih bisa diisi hari ini).
function LateReminder({ tasks }: { tasks: { href: string; title: string }[] }) {
  if (tasks.length === 0) return null;
  return (
    <div className="flex items-start gap-fib-1 rounded-lg bg-warning-soft p-fib-2 text-sm text-warning">
      <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        {tasks.map((task, index) => (
          <span key={task.href}>
            {index > 0 ? " dan " : ""}
            <Link href={task.href} className="font-medium underline underline-offset-2">
              {task.title}
            </Link>
          </span>
        ))}{" "}
        kemarin belum dikirim.
      </p>
    </div>
  );
}

// Dashboard karyawan (spesifikasi 5.4): dua kartu tugas, Penerimaan Barang lalu Rekap Stok.
export async function OutletDashboard() {
  const user = await requirePageUser("outlet_admin");
  const warehouseId = user.warehouseId!;
  const today = todayKey();
  const date = toDbDate(today);
  const yesterday = previousDateKey(today);
  const [session, filledItems, yesterdaySession, incoming] = await Promise.all([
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
    // Jumlah saja; admin outlet tidak menerima harga.
    listIncomingShipments(db, user, today),
  ]);
  const holiday = session?.status === "holiday";
  const waitingRows = incoming.filter((row) => row.status === "in_transit");
  const waiting = waitingRows.length;

  // Kiriman diterima dulu, karena rekap stok ditolak selama masih ada kiriman yang belum diterima.
  const tasks: Task[] = [
    {
      title: "Penerimaan Barang",
      icon: Truck,
      // Satu kiriman menunggu: langsung buka kiriman itu. Lebih dari satu: buka daftarnya.
      href: waiting === 1 ? `/outlet/shipments/${waitingRows[0].id}` : "/outlet/shipments",
      action: "Periksa",
      finished: waiting === 0,
      status:
        waiting > 0
          ? { tone: "pending", label: "Menunggu diterima" }
          : { tone: "done", label: "Selesai" },
      description: waiting > 0 ? `${waiting} kiriman menunggu diperiksa` : "Tidak ada kiriman",
    },
    {
      title: "Rekap Stok",
      icon: ClipboardCheck,
      href: "/outlet/counts",
      action: "Isi",
      finished: holiday || Boolean(session),
      // Rinciannya (tanpa perubahan atau jumlah barang) ada di deskripsi kartu.
      status: countStatus(
        { date: today, status: session?.status ?? "open" },
        today,
        clockKey(new Date()) >= DAILY_DEADLINE,
      ),
      description: holiday
        ? "Libur"
        : session
          ? session.noChange
            ? "Terkirim, tanpa perubahan"
            : `Terkirim, ${filledItems} barang diubah`
          : waiting > 0
            ? "Terima kiriman dulu"
            : "Belum dikirim",
    },
  ];

  return (
    <>
      <DashboardHeader title="Dashboard">
        <TodayPill date={new Date()} />
      </DashboardHeader>

      <LateReminder
        tasks={
          yesterdaySession
            ? []
            : [{ href: `/outlet/counts?date=${yesterday}`, title: "Rekap Stok" }]
        }
      />

      <section aria-label="Tugas" className="grid gap-fib-2 sm:grid-cols-2">
        {tasks.map((task) => (
          <TaskCard key={task.title} task={task} />
        ))}
      </section>

      {session ? null : (
        <SectionCard>
          <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">Outlet tutup hari ini?</p>
            <HolidayButton
              outletName={user.warehouseName ?? "Outlet"}
              date={today}
              label="Hari ini libur"
            />
          </div>
        </SectionCard>
      )}
    </>
  );
}
