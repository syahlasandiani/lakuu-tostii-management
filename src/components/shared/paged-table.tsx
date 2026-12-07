"use client";

import { useState, type ReactNode } from "react";

import { Pagination } from "@/components/shared/pagination";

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
  const [pageSize, setPageSize] = useState(25);
  // Bila isi tabel berubah (filter lain) dan halaman aktif tidak ada lagi, kembali ke halaman terakhir.
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));

  return (
    <>
      <table className={className}>
        {head}
        <tbody>{rows.slice((current - 1) * pageSize, current * pageSize)}</tbody>
      </table>
      <Pagination
        page={current}
        pageSize={pageSize}
        total={rows.length}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        noun={noun}
      />
    </>
  );
}
