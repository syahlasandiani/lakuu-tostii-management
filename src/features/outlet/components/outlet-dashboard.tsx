import Link from "next/link";
import { ClipboardCheck, Truck, type LucideIcon } from "lucide-react";

import { DashboardHeader } from "@/components/layout/dashboard-header";
import { cardClass } from "@/components/shared/section-card";
import { TodayPill } from "@/components/shared/today-pill";
import { Button } from "@/components/ui/button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { countStatus, DAILY_DEADLINE } from "@/lib/count-status";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { missedYesterdayReport } from "@/server/services/counts";
import { listIncomingShipments } from "@/server/services/shipment-queries";
import { clockKey, todayKey, toDbDate } from "@/server/time";

type Task = {
  title: string;
  icon: LucideIcon;
  // Hanya bila menambah fakta di luar label status (jumlah, tanggal, atau yang harus didahulukan).
  description?: string;
  status: { tone: StatusTone; label: string };
  finished: boolean;
  href: string;
  // Kata kerja tombol selama tugas belum selesai (misalnya "Periksa" untuk kiriman).
  action: string;
  // Belum bisa dikerjakan karena menunggu tugas lain: tombolnya bergaris, supaya hanya tugas yang
  // bisa dikerjakan sekarang yang berwarna maroon.
  blocked?: boolean;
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
        {task.description ? (
          <p className="text-sm text-muted-foreground">{task.description}</p>
        ) : null}
      </div>
      <Button
        asChild
        variant={task.finished || task.blocked ? "outline" : "default"}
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

// Dashboard karyawan (spesifikasi 5.4): dua kartu tugas, Kiriman Masuk lalu Rekap Stok. Tanda
// libur ada di form Rekap Stok, tidak di sini (keputusan 13 Desember 2026).
export async function OutletDashboard() {
  const user = await requirePageUser("outlet_admin");
  const warehouseId = user.warehouseId!;
  const today = todayKey();
  const date = toDbDate(today);
  const [session, filledItems, missed, incoming] = await Promise.all([
    db.countSession.findUnique({
      where: { date_warehouseId_type: { date, warehouseId, type: "daily" } },
      select: { status: true, noChange: true },
    }),
    db.stockCount.count({ where: { date, warehouseId, type: "daily" } }),
    missedYesterdayReport(db, warehouseId, today),
    // Jumlah saja; admin outlet tidak menerima harga.
    listIncomingShipments(db, user, today),
  ]);
  const holiday = session?.status === "holiday";
  const waitingRows = incoming.filter((row) => row.status === "in_transit");
  const waiting = waitingRows.length;

  // Rekap stok ditolak server selama kiriman bertanggal sampai hari rekap belum diterima.
  const blockedUntil = (day: string) => waitingRows.some((row) => row.date <= day);

  // Rekap kemarin yang belum dikirim didahulukan: kartu Rekap Stok menunjuk kemarin (Lewat batas)
  // sampai terkirim, baru kemudian hari ini.
  const recap: Task = missed
    ? {
        title: "Rekap Stok",
        icon: ClipboardCheck,
        href: `/outlet/counts?date=${missed}`,
        action: "Isi",
        finished: false,
        blocked: blockedUntil(missed),
        status: countStatus({ date: missed, status: "open" }, today, false),
        description: blockedUntil(missed)
          ? `Kemarin, ${formatDateKey(missed)} · Terima kiriman dulu`
          : `Kemarin, ${formatDateKey(missed)}`,
      }
    : {
        title: "Rekap Stok",
        icon: ClipboardCheck,
        href: "/outlet/counts",
        action: "Isi",
        finished: holiday || Boolean(session),
        blocked: !session && blockedUntil(today),
        // Label menyebut statusnya; deskripsi hanya menambah rincian (jumlah barang diubah atau
        // kiriman yang harus diterima dulu), tidak mengulang label.
        status: countStatus(
          { date: today, status: session?.status ?? "open" },
          today,
          clockKey(new Date()) >= DAILY_DEADLINE,
        ),
        description:
          session && !holiday
            ? session.noChange
              ? "Tanpa perubahan"
              : `${filledItems} barang diubah`
            : !session && blockedUntil(today)
              ? "Terima kiriman dulu"
              : undefined,
      };

  // Kiriman diterima dulu, karena rekap stok ditolak selama masih ada kiriman yang belum diterima.
  const tasks: Task[] = [
    {
      title: "Kiriman Masuk",
      icon: Truck,
      // Satu kiriman menunggu: langsung buka kiriman itu. Lebih dari satu: buka daftarnya.
      href: waiting === 1 ? `/outlet/shipments/${waitingRows[0].id}` : "/outlet/shipments",
      action: "Periksa",
      finished: waiting === 0,
      // Tidak ada kiriman bukan tugas yang selesai: abu, bukan hijau.
      status:
        waiting > 0
          ? { tone: "pending", label: "Menunggu diterima" }
          : { tone: "idle", label: "Tidak ada kiriman" },
      description: waiting > 0 ? `${waiting} kiriman menunggu diperiksa` : undefined,
    },
    recap,
  ];

  return (
    <>
      <DashboardHeader title="Dashboard">
        <TodayPill date={new Date()} />
      </DashboardHeader>

      <section aria-label="Tugas" className="grid gap-fib-2 sm:grid-cols-2">
        {tasks.map((task) => (
          <TaskCard key={task.title} task={task} />
        ))}
      </section>
    </>
  );
}
