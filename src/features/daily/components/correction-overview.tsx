import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarOff, CircleCheck, CircleDashed } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { Input } from "@/components/ui/input";
import { CancelHolidayButton } from "@/features/daily/components/cancel-holiday-button";
import { CountCorrection } from "@/features/daily/components/count-correction";
import { HolidayButton } from "@/features/daily/components/holiday-button";
import { formatClock, formatDateKey, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getCorrectionCountSheet } from "@/server/dto/counts";
import { getRevenueDay } from "@/server/dto/revenues";
import { isValidDateKey, todayKey } from "@/server/time";

// Koreksi rekap stok satu outlet pada satu tanggal oleh Super Admin (spesifikasi 3.8 dan 5.3).
// Dibuka dari Dashboard. Koreksi pemasukan ada di Laporan Keuangan › Pemasukan.
export async function CorrectionOverview({
  params,
  searchParams,
}: PageProps<"/super/stock/correction/[warehouseId]">) {
  const user = await requirePageUser("super_admin");
  const [{ warehouseId }, query] = await Promise.all([params, searchParams]);
  const today = todayKey();
  const date =
    typeof query.date === "string" && isValidDateKey(query.date) && query.date <= today
      ? query.date
      : today;
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === warehouseId);
  if (!outlet) notFound();
  const [sheet, revenue] = await Promise.all([
    getCorrectionCountSheet(db, user, outlet.id, date),
    getRevenueDay(db, user, outlet.id, date),
  ]);
  const session = sheet.session;
  const holiday = session?.status === "holiday";
  const StatusIcon = holiday ? CalendarOff : session ? CircleCheck : CircleDashed;

  return (
    <>
      <Link
        href="/super/dashboard"
        className="flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Dashboard
      </Link>
      <PageHeader title={`${outlet.name} · ${formatDateKey(date)}`}>
        <SegmentedNav
          label="Pilih outlet"
          active={String(outlet.id)}
          items={outlets.map((item) => ({
            key: String(item.id),
            label: item.name,
            href: `/super/stock/correction/${item.id}?date=${date}`,
          }))}
        />
      </PageHeader>

      <SectionCard>
        <div className="flex flex-col gap-fib-2 md:flex-row md:items-end md:justify-between">
          <AutoSubmitForm
            action={`/super/stock/correction/${outlet.id}`}
            className="flex flex-col gap-fib-1"
          >
            <label htmlFor="correction-date" className="text-sm font-medium">
              Tanggal
            </label>
            <Input
              id="correction-date"
              type="date"
              name="date"
              defaultValue={date}
              max={today}
              className="h-11 w-52"
            />
          </AutoSubmitForm>
          {session || revenue.submitted ? null : (
            <HolidayButton outletId={outlet.id} outletName={outlet.name} date={date} />
          )}
        </div>
        <div className="flex items-start gap-fib-1">
          <StatusIcon
            className={cn(
              "mt-0.5 size-5 shrink-0",
              session && !holiday ? "text-emerald-600" : "text-muted-foreground",
            )}
            aria-hidden
          />
          <p className="text-sm">
            {session ? (
              <>
                <span className="font-medium">
                  {holiday ? "Libur" : session.noChange ? "Terkirim, tanpa perubahan" : "Terkirim"}
                </span>{" "}
                <span className="text-muted-foreground">
                  oleh {session.completedBy} pukul {formatClock(new Date(session.completedAt))}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Laporan stok tanggal ini belum dikirim.</span>
            )}
          </p>
        </div>
      </SectionCard>

      {holiday ? (
        <SectionCard>
          <div className="flex flex-col items-center justify-center gap-fib-2 py-fib-6 text-center">
            <div className="rounded-full bg-surface p-fib-3 text-muted-foreground">
              <CalendarOff className="size-8" />
            </div>
            <h3 className="text-base font-semibold">Outlet ditandai libur</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              {outlet.name} ditandai libur pada {formatDateKey(date)} oleh {session.completedBy}
              {session.completedAt ? ` pukul ${formatClock(new Date(session.completedAt))}` : ""}.
              Rekap stok tidak perlu diisi pada hari libur.
            </p>
            <div className="mt-fib-2">
              <CancelHolidayButton warehouseId={outlet.id} outletName={outlet.name} date={date} />
            </div>
          </div>
        </SectionCard>
      ) : (
        <CountCorrection
          key={`${outlet.id}:${date}`}
          warehouseId={outlet.id}
          date={date}
          items={sheet.items.map((row) => ({
            itemId: row.itemId,
            code: row.code,
            name: row.name,
            category: row.category,
            baseUnit: formatUnit(row.unit),
            wholeOnly: row.unit === "pcs",
            expected: Number(row.expected),
            submitted: row.physicalQuantity === null ? null : Number(row.physicalQuantity),
          }))}
        />
      )}
    </>
  );
}
