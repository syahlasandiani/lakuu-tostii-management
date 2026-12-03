import { cn } from "@/lib/utils";

// Baris pilihan di bawah judul halaman, sama di semua halaman daftar: lokasi (gudang atau outlet)
// di kiri, periode (bulan atau hari) dan tindakan periode di kanan. Filter barang (kategori,
// status, cari) tidak di sini, tetapi di bagian atas kartu tabel.
export function PageToolbar({
  start,
  end,
  className,
}: {
  start?: React.ReactNode;
  end?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-fib-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between",
        className,
      )}
    >
      {start ? <div className="min-w-0">{start}</div> : null}
      {end ? <div className="flex flex-wrap items-center gap-fib-2 lg:ml-auto">{end}</div> : null}
    </div>
  );
}
