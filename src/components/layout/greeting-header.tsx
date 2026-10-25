import { HeaderSlot } from "@/components/layout/page-header";

// Pembuka dashboard (Super Admin dan karyawan): sapaan sebagai judul terbesar halaman, satu kalimat
// keadaan hari ini, dan bilah kemajuan laporan.
export function GreetingHeader({
  name,
  description,
  progress,
  children,
}: {
  name: string;
  description: string;
  progress?: { done: number; total: number; label: string };
  // Isi di kanan sapaan, misalnya tanggal hari ini.
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-fib-2">
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl">Halo, {name}</h1>
          <p className="text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-fib-1">
          {children}
          <HeaderSlot />
        </div>
      </div>
      {progress ? (
        <div
          className="h-2 overflow-hidden rounded-full bg-primary-soft"
          role="progressbar"
          aria-label={progress.label}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
