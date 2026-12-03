import { SectionCard } from "@/components/shared/section-card";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";
import { headRow } from "@/components/shared/table-styles";
import { cn } from "@/lib/utils";

type ComparisonProps = {
  dates: string[];
  rows: {
    itemId: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    minStock: string;
    quantities: string[];
  }[];
};

const headCell =
  "h-[3.4375rem] px-fib-2 text-xs font-semibold text-latte-foreground first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[3.4375rem] px-fib-2 text-sm";

// Stok akhir hari H-3, H-2, H-1, dan hari ini (KF-12). Angka di bawah stok minimum ditandai.
export function StockComparison({ dates, rows }: ComparisonProps) {
  return (
    <SectionCard title="Perbandingan">
      <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[38rem] border-collapse">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cn(headCell, "text-left")}>
                Barang
              </th>
              {dates.map((date, index) => (
                <th key={date} scope="col" className={cn(headCell, "text-right")}>
                  {index === dates.length - 1
                    ? "Hari ini"
                    : formatDateKey(date).replace(/ \d{4}$/, "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.itemId} className="border-b last:border-0">
                <th scope="row" className={cn(bodyCell, "text-left font-normal")}>
                  <span className="font-medium">{row.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {row.code} · {row.category}
                  </span>
                </th>
                {row.quantities.map((quantity, index) => {
                  const low = Number(row.minStock) > 0 && Number(quantity) < Number(row.minStock);
                  return (
                    <td
                      key={dates[index]}
                      className={cn(bodyCell, "text-right", low && "font-medium text-amber-700")}
                    >
                      {formatQuantity(Number(quantity), formatUnit(row.unit))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Oranye: di bawah stok minimum.</p>
    </SectionCard>
  );
}
