import { ArrowLeft, ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

const buttonClass =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border bg-card px-fib-1 text-sm font-medium shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40";

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm font-medium">
        Menampilkan {first}–{last} dari {total}
      </p>
      <nav aria-label="Halaman" className="flex items-center gap-fib-1">
        <button
          type="button"
          className={cn(buttonClass, "px-fib-2")}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ArrowLeft className="size-4" aria-hidden />
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
          <button
            key={number}
            type="button"
            aria-current={number === page ? "page" : undefined}
            className={cn(buttonClass, number === page && "border-primary text-primary")}
            onClick={() => onPageChange(number)}
          >
            {number}
          </button>
        ))}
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
