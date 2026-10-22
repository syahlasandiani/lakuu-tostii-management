"use client";

import { useMemo, useState } from "react";
import { FileDown, PackageSearch, Search } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ItemIcon } from "@/components/shared/item-icon";
import { NativeSelect } from "@/components/shared/native-select";
import { Pagination } from "@/components/shared/pagination";
import { SectionCard } from "@/components/shared/section-card";
import { Input } from "@/components/ui/input";
import { StockStatusBadge } from "@/features/stock/components/stock-status-badge";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockRow, StockStatus } from "@/features/stock/types";
import { downloadCsv } from "@/lib/csv";
import { formatQuantity, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

// "restock": stok rendah atau habis (di bawah stok minimum), dipakai tautan dari dashboard.
export type StatusFilter = StockStatus | "all" | "restock";

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "restock", label: "Perlu diisi ulang" },
  { value: "in_stock", label: stockStatusLabel.in_stock },
  { value: "low_stock", label: stockStatusLabel.low_stock },
  { value: "out_of_stock", label: stockStatusLabel.out_of_stock },
];

const PAGE_SIZE = 10;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

type StockTableProps = {
  rows: StockRow[];
  initialQuery?: string;
  initialStatus?: StatusFilter;
  warehouseName: string;
  // Kolom Nilai hanya untuk Super Admin.
  showValue: boolean;
};

export function StockTable({
  rows,
  initialQuery = "",
  initialStatus = "all",
  warehouseName,
  showValue,
}: StockTableProps) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (status === "all" ||
          row.status === status ||
          (status === "restock" && row.status !== "in_stock")) &&
        (keyword === "" ||
          row.name.toLowerCase().includes(keyword) ||
          row.code.toLowerCase().includes(keyword)),
    );
  }, [rows, query, status]);

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Mengekspor barang yang sedang tampil menurut pencarian dan filter.
  function handleExport() {
    downloadCsv(`stok-${warehouseName.toLowerCase()}.csv`, [
      [
        "Kode",
        "Barang",
        "Kategori",
        "Stok",
        "Minimum",
        "Satuan",
        "Status",
        ...(showValue ? ["Nilai"] : []),
      ],
      ...filtered.map((row) => [
        row.code,
        row.name,
        row.category,
        String(row.quantity).replace(".", ","),
        String(row.minStock).replace(".", ","),
        row.baseUnit,
        stockStatusLabel[row.status],
        ...(showValue ? [Math.round(row.value ?? 0)] : []),
      ]),
    ]);
  }

  return (
    <SectionCard>
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative lg:w-80">
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Cari nama atau kode barang"
            aria-label="Cari barang"
            className="h-11 pr-10"
          />
          <Search
            className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
        <div className="flex gap-fib-1">
          {/* HP: status dalam satu pilihan, supaya tidak perlu digeser ke samping. */}
          <NativeSelect
            aria-label="Filter status stok"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as StatusFilter);
              setPage(1);
            }}
            wrapperClassName="min-w-0 flex-1 sm:hidden"
          >
            {statusFilters.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.value === "all" ? "Semua status" : filter.label}
              </option>
            ))}
          </NativeSelect>
          <div className="hidden gap-fib-1 sm:flex" role="group" aria-label="Filter status stok">
            {statusFilters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={status === filter.value}
                onClick={() => {
                  setStatus(filter.value);
                  setPage(1);
                }}
                className={cn(
                  "h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors",
                  status === filter.value ? "border-primary text-primary" : "hover:bg-surface",
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-50"
          >
            <FileDown className="size-4" aria-hidden />
            Ekspor
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          plain
          icon={PackageSearch}
          title="Tidak ada barang yang cocok"
          description="Coba kata kunci lain atau ganti filter status."
        />
      ) : (
        <>
          {/* Laptop: tabel */}
          <table className="hidden w-full table-fixed border-collapse md:table">
            {/* Kolom terbagi rata dan semuanya rata kiri, supaya jarak antar kolom seragam. */}
            <colgroup>
              {(showValue ? [28, 14, 14, 14, 15, 15] : [34, 16, 16, 16, 18]).map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className="bg-surface">
                <th scope="col" className={headCell}>
                  Barang
                </th>
                <th scope="col" className={headCell}>
                  Kategori
                </th>
                <th scope="col" className={headCell}>
                  Stok
                </th>
                <th scope="col" className={headCell}>
                  Minimum
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
                {showValue ? (
                  <th scope="col" className={headCell}>
                    Nilai
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.code} className="border-b transition-colors hover:bg-surface/60">
                  <td className={bodyCell}>
                    <div className="flex items-center gap-fib-2">
                      <ItemIcon category={row.category} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{row.name}</p>
                        <p className="text-xs text-muted-foreground">{row.code}</p>
                      </div>
                    </div>
                  </td>
                  <td className={bodyCell}>{row.category}</td>
                  <td className={bodyCell}>{formatQuantity(row.quantity, row.baseUnit)}</td>
                  <td className={cn(bodyCell, "text-muted-foreground")}>
                    {formatQuantity(row.minStock, row.baseUnit)}
                  </td>
                  <td className={bodyCell}>
                    <StockStatusBadge status={row.status} />
                  </td>
                  {showValue ? (
                    <td className={bodyCell}>
                      {row.value === null ? "-" : formatRupiah(row.value)}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>

          {/* HP: daftar */}
          <ul className="flex flex-col md:hidden">
            {visible.map((row) => (
              <li
                key={row.code}
                className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0"
              >
                <div className="flex min-w-0 items-center gap-fib-2">
                  <ItemIcon category={row.category} />
                  <div className="flex min-w-0 flex-col gap-0.5 leading-tight">
                    <p className="truncate font-medium">{row.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.code} · {row.category}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Minimum {formatQuantity(row.minStock, row.baseUnit)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-fib-1">
                  <p className="font-medium">{formatQuantity(row.quantity, row.baseUnit)}</p>
                  <StockStatusBadge status={row.status} />
                </div>
              </li>
            ))}
          </ul>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPageChange={setPage}
          />
        </>
      )}
    </SectionCard>
  );
}
