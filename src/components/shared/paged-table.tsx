"use client";

import { useRef, useState, type ReactNode } from "react";

import { Pagination } from "@/components/shared/pagination";
import { cn } from "@/lib/utils";

// Tabel dari halaman server yang barisnya dibagi per halaman di browser, dengan kaki tabel yang sama
// seperti tabel Stok Barang. head: <colgroup> dan <thead>; rows: semua <tr> yang sudah jadi.
export function PagedTable({
  className,
  head,
  rows,
  noun,
}: {
  className?: string;
  head: ReactNode;
  rows: ReactNode[];
  noun?: string;
}) {
  const [page, setPage] = useState(1);
  const tableRef = useRef<HTMLTableElement>(null);
  // Pindah halaman dari kaki tabel: bila kepala tabel sudah tergulir lewat, tabel digulir kembali ke
  // atas supaya halaman baru terbaca dari baris pertama.
  function changePage(next: number) {
    setPage(next);
    const table = tableRef.current;
    if (table && table.getBoundingClientRect().top < 0) table.scrollIntoView({ block: "start" });
  }
  const [pageSize, setPageSize] = useState(25);
  // Bila isi tabel berubah (filter lain) dan halaman aktif tidak ada lagi, kembali ke halaman terakhir.
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));

  return (
    <>
      <table ref={tableRef} className={cn("scroll-mt-fib-3", className)}>
        {head}
        <tbody>{rows.slice((current - 1) * pageSize, current * pageSize)}</tbody>
      </table>
      <Pagination
        page={current}
        pageSize={pageSize}
        total={rows.length}
        onPageChange={changePage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        noun={noun}
      />
    </>
  );
}
