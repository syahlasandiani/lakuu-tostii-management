"use client";

import { useRouter } from "next/navigation";

import { Select } from "@/components/shared/select";
import { PAGE_SIZE_OPTIONS } from "@/components/shared/page-size";

// Pilihan jumlah baris per halaman untuk tabel yang halamannya disimpan di alamat (LinkPagination).
// hrefs: alamat untuk setiap pilihan, sudah kembali ke halaman 1.
export function PageSizeLinkSelect({
  value,
  hrefs,
}: {
  value: number;
  hrefs: Record<number, string>;
}) {
  const router = useRouter();
  return (
    <label className="col-start-2 row-start-1 flex items-center gap-fib-1 justify-self-end text-sm text-muted-foreground 2xl:col-start-3">
      <span className="whitespace-nowrap">Baris per halaman</span>
      <Select
        value={value}
        onChange={(event) => router.push(hrefs[Number(event.target.value)], { scroll: false })}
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
  );
}
