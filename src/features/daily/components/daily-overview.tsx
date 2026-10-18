import { CalendarOff, CircleCheck, CircleDashed } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { WarehouseTabs } from "@/components/shared/warehouse-tabs";
import { CountCorrection } from "@/features/daily/components/count-correction";
import { HolidayButton } from "@/features/daily/components/holiday-button";
import { RevenueCorrection } from "@/features/daily/components/revenue-correction";
import { formatClock, formatDateKey, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getCorrectionCountSheet } from "@/server/dto/counts";
import { getRevenueDay } from "@/server/dto/revenues";
import { isValidDateKey, todayKey } from "@/server/time";

function StatusLine({
  label,
  status,
  detail,
}: {
  label: string;
  status: "done" | "holiday" | "open";
  detail: string;
}) {
  const Icon = status === "done" ? CircleCheck : status === "holiday" ? CalendarOff : CircleDashed;
  return (
    <div className="flex items-start gap-fib-1">
      <Icon
        className={cn(
          "mt-0.5 size-5 shrink-0",
          status === "done" ? "text-emerald-600" : "text-muted-foreground",
        )}
        aria-hidden
      />
      <div className="flex flex-col leading-tight">
        <span className="font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{detail}</span>
      </div>
    </div>
  );
}

// Laporan harian satu outlet pada satu tanggal, sekaligus tempat koreksi Super Admin (KF-18).
export async function DailyOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/daily">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const today = todayKey();
  const date =
    typeof params.date === "string" && isValidDateKey(params.date) && params.date <= today
      ? params.date
      : today;
  const outlets = await db.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const outlet = outlets.find((item) => String(item.id) === params.warehouse) ?? outlets[0];
  const [sheet, revenue] = await Promise.all([
    getCorrectionCountSheet(db, user, outlet.id, date),
    getRevenueDay(db, user, outlet.id, date),
  ]);
  const holiday = sheet.session?.status === "holiday";

  return (
    <>
      <PageHeader title={`Laporan harian ${outlet.name}`} description={formatDateKey(date)}>
        <WarehouseTabs
          warehouses={outlets.map((item) => ({ key: String(item.id), name: item.name }))}
          active={String(outlet.id)}
          basePath="/super/daily"
          query={{ date }}
        />
      </PageHeader>

      <SectionCard>
        <div className="flex flex-col gap-fib-2 md:flex-row md:items-end md:justify-between">
          <form className="flex flex-wrap items-end gap-fib-1" action="/super/daily">
            <input type="hidden" name="warehouse" value={outlet.id} />
            <label className="flex flex-col gap-fib-1 text-sm font-medium">
              Tanggal
              <input
                type="date"
                name="date"
                defaultValue={date}
                max={today}
                className="h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs"
              />
            </label>
            <button
              type="submit"
              className="h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
            >
              Tampilkan
            </button>
          </form>
          {sheet.session || revenue.submitted ? null : (
            <HolidayButton outletId={outlet.id} outletName={outlet.name} date={date} />
          )}
        </div>
        <div className="grid gap-fib-2 sm:grid-cols-2">
          <StatusLine
            label="Cek Stok"
            status={holiday ? "holiday" : sheet.session ? "done" : "open"}
            detail={
              holiday
                ? "Libur"
                : sheet.session
                  ? `${sheet.session.noChange ? "Tanpa perubahan" : "Terkirim"} oleh ${sheet.session.completedBy}, pukul ${formatClock(new Date(sheet.session.completedAt))}`
                  : "Belum dikirim"
            }
          />
          <StatusLine
            label="Pemasukan"
            status={holiday ? "holiday" : revenue.submitted ? "done" : "open"}
            detail={
              holiday
                ? "Libur"
                : revenue.submitted
                  ? `${formatRupiah(Number(revenue.submitted.total))} oleh ${revenue.submitted.createdBy}`
                  : "Belum dikirim"
            }
          />
        </div>
      </SectionCard>

      {holiday ? null : (
        <RevenueCorrection
          key={`${outlet.id}:${date}:revenue`}
          warehouseId={outlet.id}
          date={date}
          cash={revenue.submitted ? Number(revenue.submitted.cash) : null}
          qris={revenue.submitted ? Number(revenue.submitted.qris) : null}
        />
      )}
      <CountCorrection
        key={`${outlet.id}:${date}:count`}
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
    </>
  );
}
