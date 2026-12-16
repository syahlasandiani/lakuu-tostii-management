import { notFound } from "next/navigation";
import { CalendarOff, ClipboardList, Lock, PencilLine, Store } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { DayNav } from "@/components/shared/day-nav";
import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { StatusBadge } from "@/components/shared/status-badge";
import { CancelHolidayButton } from "@/features/daily/components/cancel-holiday-button";
import { CountCorrection } from "@/features/daily/components/count-correction";
import { correctionText, countStatus, DAILY_DEADLINE } from "@/lib/count-status";
import { formatClock, formatDateKey, formatMonth, formatUnit, toDateKey } from "@/lib/format";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getCorrectionCountSheet } from "@/server/dto/counts";
import { isMonthClosed } from "@/server/services/periods";
import { clockKey, fromDbDate, isValidDateKey, todayKey, type DateKey } from "@/server/time";

// Koreksi rekap stok satu outlet pada satu tanggal oleh Super Admin (spesifikasi 3.8 dan 5.3).
// Super Admin tidak mengisi rekap: hanya laporan yang sudah dikirim yang bisa dikoreksi, dan libur
// yang salah bisa dibatalkan. Tanpa koreksi, laporan dianggap benar. Menu Rekap Stok › Rekap Outlet;
// juga dibuka dari Dashboard dan lonceng.
export async function CorrectionOverview({
  params,
  searchParams,
}: PageProps<"/super/stock/counts/[warehouseId]">) {
  const user = await requirePageUser("super_admin");
  const [{ warehouseId }, query] = await Promise.all([params, searchParams]);
  const today = todayKey();
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === warehouseId);
  if (!outlet) notFound();
  // Tanpa tanggal di alamat, halaman dibuka pada laporan terakhir yang sudah dikirim outlet ini
  // (laporan hari ini baru masuk menjelang tutup), atau hari ini bila belum pernah ada laporan.
  const date = (
    typeof query.date === "string" && isValidDateKey(query.date) && query.date <= today
      ? query.date
      : await latestReportDate(outlet.id, today)
  ) as DateKey;
  const [sheet, closed] = await Promise.all([
    getCorrectionCountSheet(db, user, outlet.id, date),
    isMonthClosed(db, date),
  ]);
  const closedMonth = closed ? formatMonth(date.slice(0, 7)) : null;
  const session = sheet.session;
  const holiday = session?.status === "holiday";

  // Status laporan karyawan: satu pil di kepala daftar, bukan kartu sendiri.
  const named = countStatus(
    { date, status: session?.status ?? "open", noChange: session?.noChange },
    today,
    clockKey(new Date()) >= DAILY_DEADLINE,
  );
  // Jam kirim; tanggalnya ikut ditulis bila laporan dikirim di hari lain (misalnya pagi berikutnya).
  const sentAt = (at: Date) =>
    toDateKey(at) === date ? formatClock(at) : `${formatDateKey(toDateKey(at))} ${formatClock(at)}`;
  const status =
    session && !holiday
      ? { ...named, label: `${named.label} · ${sentAt(new Date(session.completedAt))}` }
      : named;
  const statusBar = (
    <div className="flex flex-wrap items-center gap-fib-1">
      <StatusBadge {...status} />
      {session ? (
        <span className="text-sm text-muted-foreground">{session.completedBy}</span>
      ) : null}
    </div>
  );

  return (
    <>
      <PageHeader title="Rekap Stok" />
      <SectionTabs section="recap" />

      {/* Baris pilihan yang sama dengan halaman lain: outlet di kiri, tanggal di kanan. */}
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih outlet"
            active={String(outlet.id)}
            items={outlets.map((item) => ({
              key: String(item.id),
              label: item.name,
              href: `/super/stock/counts/${item.id}?date=${date}`,
              icon: Store,
            }))}
          />
        }
        end={<DayNav action={`/super/stock/counts/${outlet.id}`} date={date} />}
      />

      {!session ? (
        // Super Admin tidak mengisi rekap stok; laporan yang belum dikirim belum bisa dikoreksi.
        <SectionCard title="Laporan rekap stok" action={statusBar}>
          <EmptyState plain icon={ClipboardList} title="Belum ada laporan untuk dikoreksi" />
        </SectionCard>
      ) : holiday ? (
        <SectionCard title="Laporan rekap stok" action={statusBar}>
          {/* Nama penanda libur sudah ada di kepala kartu; di sini cukup kapan ditandai. */}
          <EmptyState
            plain
            icon={CalendarOff}
            title="Outlet ditandai libur"
            description={`Ditandai ${formatDateKey(toDateKey(new Date(session.completedAt)))} pukul ${formatClock(new Date(session.completedAt))}.`}
          >
            {closedMonth ? (
              <p className="flex items-center gap-fib-1 text-sm text-muted-foreground">
                <Lock className="size-4 shrink-0" aria-hidden />
                {closedMonth} sudah diakhiri, data stoknya terkunci.
              </p>
            ) : (
              <CancelHolidayButton warehouseId={outlet.id} outletName={outlet.name} date={date} />
            )}
          </EmptyState>
        </SectionCard>
      ) : (
        <CountCorrection
          key={`${outlet.id}:${date}`}
          warehouseId={outlet.id}
          date={date}
          title="Laporan rekap stok"
          headerAction={statusBar}
          closedMonth={closedMonth}
          notice={
            session.correction ? (
              <p className="-mt-fib-1 flex items-start gap-fib-1 text-sm text-muted-foreground">
                <PencilLine className="mt-0.5 size-4 shrink-0" aria-hidden />
                {correctionText(session.correction, date)}
              </p>
            ) : null
          }
          items={sheet.items.map((row) => ({
            itemId: row.itemId,
            code: row.code,
            name: row.name,
            category: row.category,
            baseUnit: formatUnit(row.unit),
            wholeOnly: row.unit === "pcs",
            expected: Number(row.expected),
            submitted: row.physicalQuantity === null ? null : Number(row.physicalQuantity),
            typicalUsage: row.typicalUsage === null ? null : Number(row.typicalUsage),
          }))}
        />
      )}
    </>
  );
}

async function latestReportDate(warehouseId: number, today: DateKey): Promise<DateKey> {
  const latest = await db.countSession.findFirst({
    where: { warehouseId, type: "daily", status: "completed" },
    orderBy: { date: "desc" },
    select: { date: true },
  });
  return latest ? fromDbDate(latest.date) : today;
}
