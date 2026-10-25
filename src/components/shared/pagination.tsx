import { ArrowLeft, ArrowRight } from "lucide-react";

import { Select } from "@/components/shared/select";
import { cn } from "@/lib/utils";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  // Pilihan jumlah baris per halaman; tanpa ini pilihan tidak ditampilkan.
  onPageSizeChange?: (pageSize: number) => void;
  // Nama satuan baris, misalnya "barang".
  noun?: string;
};

export const PAGE_SIZE_OPTIONS = [10, 25, 50];

const buttonClass =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border bg-card px-fib-1 text-sm font-medium shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40";

// Nomor halaman yang ditampilkan: halaman pertama, terakhir, dan di sekitar halaman aktif.
// Sisanya diringkas "…" supaya deretan tombol tidak melebar.
function pageNumbers(page: number, pageCount: number): (number | "gap")[] {
  const shown = new Set(
    [1, 2, pageCount, page - 1, page, page + 1].filter(
      (number) => number >= 1 && number <= pageCount,
    ),
  );
  const sorted = [...shown].sort((a, b) => a - b);
  return sorted.flatMap((number, index) =>
    index > 0 && number - sorted[index - 1] > 1 ? (["gap", number] as const) : [number],
  );
}

// Kaki tabel: ringkasan baris di kiri, nomor halaman di tengah, jumlah baris per halaman di kanan.
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  noun = "baris",
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <div className="grid items-center gap-fib-2 lg:grid-cols-[1fr_auto_1fr]">
      <p className="text-sm font-medium whitespace-nowrap">
        {pageCount === 1
          ? `${total} ${noun}`
          : `Menampilkan ${first}–${last} dari ${total} ${noun}`}
      </p>
      {pageCount > 1 ? (
        <nav aria-label="Halaman" className="flex flex-wrap items-center justify-center gap-fib-1">
          <button
            type="button"
            className={cn(buttonClass, "px-fib-2")}
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ArrowLeft className="size-4" aria-hidden />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>
          {pageNumbers(page, pageCount).map((number, index) =>
            number === "gap" ? (
              <span
                key={`gap-${index}`}
                className={cn(buttonClass, "pointer-events-none text-muted-foreground")}
                aria-hidden
              >
                …
              </span>
            ) : (
              <button
                key={number}
                type="button"
                aria-current={number === page ? "page" : undefined}
                aria-label={`Halaman ${number}`}
                className={cn(
                  buttonClass,
                  number === page && "border-primary text-primary ring-1 ring-primary",
                )}
                onClick={() => onPageChange(number)}
              >
                {number}
              </button>
            ),
          )}
          <button
            type="button"
            className={cn(buttonClass, "px-fib-2")}
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </nav>
      ) : (
        <div className="hidden lg:block" />
      )}
      {onPageSizeChange ? (
        <label className="flex items-center gap-fib-1 text-sm text-muted-foreground lg:justify-self-end">
          <span className="whitespace-nowrap">Baris per halaman</span>
          <Select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            wrapperClassName="w-24 shrink-0"
            className="h-10 text-foreground"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
    </div>
  );
}
