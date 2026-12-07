"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, PackageSearch, Search } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ItemIcon } from "@/components/shared/item-icon";
import { Select } from "@/components/shared/select";
import { Pagination } from "@/components/shared/pagination";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Input } from "@/components/ui/input";
import { headCell, headRow, bodyCell, numberCell } from "@/components/shared/table-styles";
import { StockStatusBadge, stockStatusColor } from "@/features/stock/components/stock-status-badge";
import { stockStatusLabel } from "@/features/stock/lib/stock-status";
import type { StockRow, StockStatus } from "@/features/stock/types";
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

// Urutan bawaan: yang habis lalu stok rendah di atas, supaya tidak tenggelam di halaman berikutnya.
const statusRank: Record<StockStatus, number> = { out_of_stock: 0, low_stock: 1, in_stock: 2 };
const legendOrder: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];

type StockTableProps = {
  // Judul kartu, misalnya "Barang di Pusat".
  title: string;
  rows: StockRow[];
  initialQuery?: string;
  initialStatus?: StatusFilter;
  // Gudang yang tampil; "Rincian" membuka pergerakan barang itu di menu Pemakaian.
  warehouseId: number;
  // Kolom Nilai hanya untuk Super Admin.
  showValue: boolean;
  // Gudang sudah punya stok awal. Sebelum itu status belum bermakna dan tidak ditampilkan.
  opened?: boolean;
};

export function StockTable({
  title,
  rows,
  initialQuery = "",
  initialStatus = "all",
  warehouseId,
  showValue,
  opened = true,
}: StockTableProps) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.category) set.add(r.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [rows]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const matches = rows.filter(
      (row) =>
        (status === "all" ||
          row.status === status ||
          (status === "restock" && row.status !== "in_stock")) &&
        (category === "all" || row.category === category) &&
        (keyword === "" ||
          row.name.toLowerCase().includes(keyword) ||
          row.code.toLowerCase().includes(keyword)),
    );
    return opened
      ? matches.toSorted((a, b) => statusRank[a.status] - statusRank[b.status])
      : matches;
  }, [rows, query, status, category, opened]);

  const unpriced = rows.filter((row) => row.value === null).length;
  // Jumlah barang per status di kepala kartu, pengganti kartu ringkasan terpisah.
  const legend = (
    <ul className="flex flex-wrap items-center gap-x-fib-3 gap-y-fib-1 text-sm">
      <li className="text-muted-foreground">
        <span className="font-medium text-foreground">{rows.length}</span> barang
      </li>
      {opened
        ? legendOrder.map((key) => (
            <li key={key} className="flex items-center gap-1.5">
              <span
                className={cn("size-2 shrink-0 rounded-full", stockStatusColor[key].dot)}
                aria-hidden
              />
              <span className="text-muted-foreground">{stockStatusLabel[key]}</span>
              <span className="font-medium">
                {rows.filter((row) => row.status === key).length}
              </span>
            </li>
          ))
        : null}
      {showValue && unpriced > 0 ? (
        <li className="text-muted-foreground">{unpriced} belum ada harga</li>
      ) : null}
    </ul>
  );

  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const detailHref = (itemId: number) =>
    `/super/stock/usage?${new URLSearchParams({ warehouse: String(warehouseId), item: String(itemId) })}`;

  return (
    <SectionCard title={title} action={legend}>
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
        {opened ? (
          <>
            <Select
              aria-label="Saring status stok"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as StatusFilter);
                setPage(1);
              }}
              wrapperClassName="sm:w-52"
            >
              {statusFilters.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Saring kategori barang"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
              wrapperClassName="sm:w-48"
            >
              <option value="all">Semua kategori</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </>
        ) : null}
        <div className="flex gap-fib-1 sm:ml-auto">
          <div className="relative min-w-0 flex-1 sm:w-80 sm:flex-none">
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
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState plain icon={PackageSearch} title="Tidak ada barang yang cocok" />
      ) : (
        <>
          {/* Laptop: tabel */}
          <table className="w-full table-fixed border-collapse">
            {/* Kolom terbagi rata dan semuanya rata kiri, supaya jarak antar kolom seragam. */}
            <colgroup>
              {(showValue ? [34, 16, 14, 14, 13, 9] : [40, 18, 15, 17, 10]).map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={headCell}>
                  Barang
                </th>
                <th scope="col" className={headCell}>
                  Kategori
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Stok
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
                {showValue ? (
                  <th scope="col" className={cn(headCell, "text-right")}>
                    Nilai
                  </th>
                ) : null}
                <th scope="col" className={headCell}>
                  <span className="sr-only">Rincian</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.code}
                  className="relative border-b transition-colors hover:bg-surface/60"
                >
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
                  <td className={bodyCell}>
                    {opened ? (
                      <StockStatusBadge status={row.status} />
                    ) : (
                      // Sebelum stok awal diisi, status Tersedia, Stok Rendah, atau Habis belum bisa
                      // dihitung; keterangannya ada di atas tabel.
                      <StatusBadge tone="idle" label="Belum diatur" />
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
                  <td className={cn(bodyCell, "text-right")}>
                    {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                    <Link
                      href={detailHref(row.itemId)}
                      aria-label={`Rincian ${row.name}`}
                      className="inline-flex items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-0"
                    >
                      Rincian
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            noun="barang"
          />
        </>
      )}
    </SectionCard>
  );
}
