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
  { value: "all", label: "Semua status" },
  { value: "restock", label: "Stok rendah dan habis" },
  { value: "in_stock", label: stockStatusLabel.in_stock },
  { value: "low_stock", label: stockStatusLabel.low_stock },
  { value: "out_of_stock", label: stockStatusLabel.out_of_stock },
];

const PAGE_SIZE = 25;

const headCell =
  "h-11 px-fib-2 text-left text-xs font-medium text-muted-foreground first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-14 px-fib-2 text-sm";
// Angka rata kanan dengan lebar angka seragam (spesifikasi 5.5).
const numberCell = "text-right tabular-nums";

type StockTableProps = {
  rows: StockRow[];
  initialQuery?: string;
  initialStatus?: StatusFilter;
  warehouseName: string;
  // Kolom Nilai hanya untuk Super Admin.
  showValue: boolean;
  // Gudang sudah punya stok awal. Sebelum itu status belum bermakna dan tidak ditampilkan.
  opened?: boolean;
};

export function StockTable({
  rows,
  initialQuery = "",
  initialStatus = "all",
  warehouseName,
  showValue,
  opened = true,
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
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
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
        <div className="flex gap-fib-1 sm:ml-auto">
          {opened ? (
            <NativeSelect
              aria-label="Saring status stok"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as StatusFilter);
                setPage(1);
              }}
              wrapperClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
            >
              {statusFilters.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </NativeSelect>
          ) : null}
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-50"
          >
            <FileDown className="size-4" aria-hidden />
            Ekspor CSV
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          plain
          icon={PackageSearch}
          title="Tidak ada barang yang cocok"
          description="Coba kata kunci lain atau ganti saringan status."
        />
      ) : (
        <>
          {/* Laptop: tabel */}
          <table className="hidden w-full table-fixed border-collapse md:table">
            {/* Kolom terbagi rata dan semuanya rata kiri, supaya jarak antar kolom seragam. */}
            <colgroup>
              {(showValue ? [34, 14, 13, 13, 13, 13] : [38, 16, 15, 15, 16]).map((width, index) => (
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
                <th scope="col" className={cn(headCell, "text-right")}>
                  Stok
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Minimum
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
                {showValue ? (
                  <th scope="col" className={cn(headCell, "text-right")}>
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
                  <td className={cn(bodyCell, numberCell, "font-medium")}>
                    {formatQuantity(row.quantity, row.baseUnit)}
                  </td>
                  <td className={cn(bodyCell, numberCell, "text-muted-foreground")}>
                    {formatQuantity(row.minStock, row.baseUnit)}
                  </td>
                  <td className={bodyCell}>
                    {opened ? (
                      <StockStatusBadge status={row.status} />
                    ) : (
                      // Sebelum stok awal diisi status belum bermakna; keterangannya ada di atas tabel.
                      <span className="text-muted-foreground" aria-label="Belum ada stok awal">
                        –
                      </span>
                    )}
                  </td>
                  {showValue ? (
                    <td className={cn(bodyCell, numberCell)}>
                      {row.value === null ? (
                        <span className="text-xs text-muted-foreground">Belum ada harga</span>
                      ) : (
                        formatRupiah(row.value)
                      )}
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
                  <p className="font-medium tabular-nums">
                    {formatQuantity(row.quantity, row.baseUnit)}
                  </p>
                  {opened ? <StockStatusBadge status={row.status} /> : null}
                </div>
              </li>
            ))}
          </ul>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPageChange={setPage}
            noun="barang"
          />
        </>
      )}
    </SectionCard>
  );
}
