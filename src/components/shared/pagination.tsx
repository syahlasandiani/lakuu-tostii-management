import { ArrowLeft, ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  // Nama satuan baris, misalnya "barang".
  noun?: string;
};

const buttonClass =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border bg-card px-fib-1 text-sm font-medium tabular-nums shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40";

// Nomor halaman yang ditampilkan: halaman pertama, terakhir, dan dua di sekitar halaman aktif.
// Sisanya diringkas "…" supaya deretan tombol tidak melebar.
function pageNumbers(page: number, pageCount: number): (number | "gap")[] {
  const shown = new Set(
    [1, pageCount, page - 1, page, page + 1].filter((number) => number >= 1 && number <= pageCount),
  );
  const sorted = [...shown].sort((a, b) => a - b);
  return sorted.flatMap((number, index) =>
    index > 0 && number - sorted[index - 1] > 1 ? (["gap", number] as const) : [number],
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  noun = "baris",
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  if (pageCount === 1) {
    return (
      <p className="text-sm text-muted-foreground">
        {total} {noun}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        Menampilkan {first}–{last} dari {total} {noun}
      </p>
      <nav aria-label="Halaman" className="flex flex-wrap items-center gap-fib-1">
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
            <span key={`gap-${index}`} className="px-1 text-muted-foreground" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={number}
              type="button"
              aria-current={number === page ? "page" : undefined}
              aria-label={`Halaman ${number}`}
              className={cn(buttonClass, number === page && "border-primary text-primary")}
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
    </div>
  );
}
