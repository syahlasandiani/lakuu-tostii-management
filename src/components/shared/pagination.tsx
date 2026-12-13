import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { PageSizeLinkSelect } from "@/components/shared/page-size-link-select";
import { PAGE_SIZE_OPTIONS } from "@/components/shared/page-size";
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

// Angka ringkasan memakai titik ribuan ("1.234"), sama dengan angka lain di aplikasi.
const count = (value: number) => value.toLocaleString("id-ID");

const buttonClass =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border bg-card px-fib-1 text-sm font-medium transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40";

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
// Di bawah 1536 px nomor halaman tidak muat di antara keduanya, jadi pindah ke baris sendiri.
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
    <div className="grid grid-cols-[1fr_auto] items-center gap-fib-2 2xl:grid-cols-[1fr_auto_1fr]">
      {/* role="status": pembaca layar mengumumkan ringkasan ini saat halaman, jumlah baris per
          halaman, atau filter berubah, karena isi tabel berganti tanpa pindah halaman. */}
      <p role="status" className="text-sm font-medium whitespace-nowrap">
        {pageCount === 1
          ? `${count(total)} ${noun}`
          : `Menampilkan ${count(first)}–${count(last)} dari ${count(total)} ${noun}`}
      </p>
      {pageCount > 1 ? (
        <nav
          aria-label="Halaman"
          className="col-span-2 row-start-2 flex flex-wrap items-center justify-center gap-fib-1 2xl:col-span-1 2xl:col-start-2 2xl:row-start-1"
        >
          <button
            type="button"
            className={cn(buttonClass, "px-fib-2")}
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ArrowLeft className="size-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">Sebelumnya</span>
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
            <span className="sr-only sm:not-sr-only">Berikutnya</span>
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </nav>
      ) : (
        <div className="hidden 2xl:block" />
      )}
      {onPageSizeChange ? (
        <label className="col-start-2 row-start-1 flex items-center gap-fib-1 justify-self-end text-sm text-muted-foreground 2xl:col-start-3">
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

// Sama dengan Pagination, tetapi tiap tombol adalah tautan (untuk halaman server yang menyimpan nomor
// halaman di alamat, misalnya Riwayat Aktivitas). pageSizeHref: alamat untuk tiap pilihan jumlah
// baris per halaman; tanpa ini pilihan tidak ditampilkan.
export function LinkPagination({
  page,
  pageSize,
  total,
  href,
  pageSizeHref,
  noun = "baris",
}: {
  page: number;
  pageSize: number;
  total: number;
  href: (page: number) => string;
  pageSizeHref?: (pageSize: number) => string;
  noun?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const disabled = "pointer-events-none opacity-40";

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-fib-2 2xl:grid-cols-[1fr_auto_1fr]">
      {/* role="status": pembaca layar mengumumkan ringkasan ini saat halaman, jumlah baris per
          halaman, atau filter berubah, karena isi tabel berganti tanpa pindah halaman. */}
      <p role="status" className="text-sm font-medium whitespace-nowrap">
        {pageCount === 1
          ? `${count(total)} ${noun}`
          : `Menampilkan ${count(first)}–${count(last)} dari ${count(total)} ${noun}`}
      </p>
      {pageCount > 1 ? (
        <nav
          aria-label="Halaman"
          className="col-span-2 row-start-2 flex flex-wrap items-center justify-center gap-fib-1 2xl:col-span-1 2xl:col-start-2 2xl:row-start-1"
        >
          <Link
            href={href(page - 1)}
            aria-disabled={page <= 1 || undefined}
            tabIndex={page <= 1 ? -1 : undefined}
            className={cn(buttonClass, "px-fib-2", page <= 1 && disabled)}
          >
            <ArrowLeft className="size-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">Sebelumnya</span>
          </Link>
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
              <Link
                key={number}
                href={href(number)}
                aria-current={number === page ? "page" : undefined}
                aria-label={`Halaman ${number}`}
                className={cn(
                  buttonClass,
                  number === page && "border-primary text-primary ring-1 ring-primary",
                )}
              >
                {number}
              </Link>
            ),
          )}
          <Link
            href={href(page + 1)}
            aria-disabled={page >= pageCount || undefined}
            tabIndex={page >= pageCount ? -1 : undefined}
            className={cn(buttonClass, "px-fib-2", page >= pageCount && disabled)}
          >
            <span className="sr-only sm:not-sr-only">Berikutnya</span>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </nav>
      ) : (
        <div className="hidden 2xl:block" />
      )}
      {pageSizeHref ? (
        <PageSizeLinkSelect
          value={pageSize}
          hrefs={Object.fromEntries(PAGE_SIZE_OPTIONS.map((size) => [size, pageSizeHref(size)]))}
        />
      ) : null}
    </div>
  );
}
