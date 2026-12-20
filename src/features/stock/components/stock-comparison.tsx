import { PagedTable } from "@/components/shared/paged-table";
import { CardCount } from "@/components/shared/card-count";
import { ItemCell } from "@/components/shared/item-cell";
import { SectionCard } from "@/components/shared/section-card";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";
import { headRow } from "@/components/shared/table-styles";
import { cn } from "@/lib/utils";

type ComparisonProps = {
  title: string;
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
export function StockComparison({ title, dates, rows }: ComparisonProps) {
  return (
    <SectionCard
      title={title}
      action={<CardCount items={[{ value: rows.length, label: "barang" }]} />}
    >
      <PagedTable
        className="w-full border-collapse"
        noun="barang"
        head={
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
        }
        rows={rows.map((row) => (
          <tr key={row.itemId} className="border-b last:border-0">
            <th scope="row" className={cn(bodyCell, "text-left font-normal")}>
              <ItemCell name={row.name} code={row.code} category={row.category} />
            </th>
            {row.quantities.map((quantity, index) => {
              const low = Number(row.minStock) > 0 && Number(quantity) < Number(row.minStock);
              return (
                <td
                  key={dates[index]}
                  className={cn(bodyCell, "text-right", low && "font-medium text-warning")}
                >
                  {formatQuantity(Number(quantity), formatUnit(row.unit))}
                </td>
              );
            })}
          </tr>
        ))}
      />
      <p className="text-xs text-muted-foreground">Oranye: di bawah stok minimum.</p>
    </SectionCard>
  );
}
