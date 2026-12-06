import { CalendarRange } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { formatQuantity, formatRupiah, formatUnit, MONTH_NAMES } from "@/lib/format";
import type { WeekRange } from "@/lib/weeks";
import { cn } from "@/lib/utils";
import type { WeeklyUsage } from "@/server/dto/weekly-usage";

// "1–6 Des", atau "1 Nov" bila minggunya hanya satu hari.
function weekLabel(week: WeekRange) {
  const [, month, fromDay] = week.from.split("-").map(Number);
  const toDay = Number(week.to.slice(8));
  const name = MONTH_NAMES[month - 1].slice(0, 3);
  return fromDay === toDay ? `${fromDay} ${name}` : `${fromDay}–${toDay} ${name}`;
}

const rupiah = (value: string | null) => (value === null ? null : formatRupiah(Number(value)));

// Tahap 3 #14: pemakaian per minggu (Senin–Minggu) dalam bulan terpilih.
export function WeeklyUsageTable({
  usage,
  location,
  periodLabel,
  central,
}: {
  usage: WeeklyUsage;
  location: string;
  periodLabel: string;
  central: boolean;
}) {
  const { weeks, rows } = usage;
  if (rows.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          plain
          icon={CalendarRange}
          title={`Belum ada pemakaian di ${location} pada ${periodLabel}`}
          description={
            central
              ? "Pemakaian berasal dari rekap harian outlet. Barang keluar dari Pusat lewat kiriman."
              : undefined
          }
        />
      </SectionCard>
    );
  }
  // Total nilai per minggu; barang belum berharga tidak ikut dijumlahkan.
  const weekTotals = weeks.map((_, index) =>
    rows.reduce((sum, row) => sum + Number(row.values[index] ?? 0), 0),
  );
  const grandTotal = rows.reduce((sum, row) => sum + Number(row.totalValue ?? 0), 0);

  return (
    <SectionCard title={`Pemakaian per minggu, ${periodLabel}`}>
      {/* HP: satu baris per barang, hanya minggu yang ada pemakaiannya; nilai per minggu di bawah. */}
      <ul className="flex flex-col md:hidden">
        {rows.map((row) => (
          <li
            key={row.itemId}
            className="flex flex-col gap-1 border-b py-fib-2 leading-tight first:pt-0"
          >
            <span className="flex items-baseline justify-between gap-fib-2">
              <span className="truncate font-medium">{row.name}</span>
              <span className="shrink-0 text-right font-medium">
                {formatQuantity(Number(row.total), formatUnit(row.unit))}
              </span>
            </span>
            {row.usage.map((quantity, index) =>
              Number(quantity) === 0 ? null : (
                <span
                  key={weeks[index].from}
                  className="flex justify-between gap-fib-2 text-xs text-muted-foreground"
                >
                  <span>{weekLabel(weeks[index])}</span>
                  <span>
                    {formatQuantity(Number(quantity), formatUnit(row.unit))}
                    {row.values[index] !== null ? ` · ${rupiah(row.values[index])}` : ""}
                  </span>
                </span>
              ),
            )}
          </li>
        ))}
        <li className="flex flex-col gap-1 pt-fib-2 leading-tight">
          <span className="flex items-baseline justify-between gap-fib-2 font-semibold">
            <span>Nilai pemakaian</span>
            <span>{formatRupiah(grandTotal)}</span>
          </span>
          {weekTotals.map((total, index) =>
            total === 0 ? null : (
              <span
                key={weeks[index].from}
                className="flex justify-between gap-fib-2 text-xs text-muted-foreground"
              >
                <span>{weekLabel(weeks[index])}</span>
                <span>{formatRupiah(total)}</span>
              </span>
            ),
          )}
        </li>
      </ul>

      <div className="relative hidden overflow-x-auto md:block">
        <table className="w-full min-w-[44rem] border-collapse">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cn(headCell, "sticky left-0 bg-latte")}>
                Barang
              </th>
              {weeks.map((week) => (
                <th
                  key={week.from}
                  scope="col"
                  className={cn(headCell, numberCell, "whitespace-nowrap")}
                >
                  {weekLabel(week)}
                </th>
              ))}
              <th scope="col" className={cn(headCell, numberCell)}>
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.itemId} className="border-b">
                <th
                  scope="row"
                  className={cn(bodyCell, "sticky left-0 bg-card text-left font-normal")}
                >
                  <span className="block max-w-[12rem] truncate font-medium">{row.name}</span>
                  <span className="block text-xs text-muted-foreground">{row.code}</span>
                </th>
                {row.usage.map((quantity, index) => (
                  <td
                    key={weeks[index].from}
                    className={cn(bodyCell, numberCell, "whitespace-nowrap")}
                  >
                    {Number(quantity) === 0 ? (
                      <span className="text-muted-foreground">–</span>
                    ) : (
                      <>
                        {formatQuantity(Number(quantity), formatUnit(row.unit))}
                        {row.values[index] !== null ? (
                          <span className="block text-xs text-muted-foreground">
                            {rupiah(row.values[index])}
                          </span>
                        ) : null}
                      </>
                    )}
                  </td>
                ))}
                <td className={cn(bodyCell, numberCell, "whitespace-nowrap font-medium")}>
                  {formatQuantity(Number(row.total), formatUnit(row.unit))}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {rupiah(row.totalValue) ?? "Belum berharga"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th
                scope="row"
                className={cn(bodyCell, "sticky left-0 bg-card text-left font-semibold")}
              >
                Nilai pemakaian
              </th>
              {weekTotals.map((total, index) => (
                <td
                  key={weeks[index].from}
                  className={cn(bodyCell, numberCell, "whitespace-nowrap font-semibold")}
                >
                  {total === 0 ? "–" : formatRupiah(total)}
                </td>
              ))}
              <td className={cn(bodyCell, numberCell, "whitespace-nowrap font-semibold")}>
                {formatRupiah(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </SectionCard>
  );
}
