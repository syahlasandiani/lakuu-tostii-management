import { HeaderSlot } from "@/components/layout/page-header";
import { ProgressBar } from "@/components/shared/progress-bar";

// Pembuka dashboard (Super Admin dan karyawan): judul halaman dan bilah kemajuan laporan hari ini.
export function DashboardHeader({
  title,
  progress,
  children,
}: {
  title: string;
  // memoryKey: bilah bergerak dari nilai yang terakhir dilihat (lihat ProgressBar).
  progress?: { done: number; total: number; label: string; memoryKey?: string };
  // Isi di kanan judul, misalnya tanggal hari ini.
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-fib-2">
      {/* Judul seukuran judul halaman lain (PageHeader), supaya tidak melompat saat pindah menu. */}
      <div className="flex flex-row items-center justify-between gap-fib-2">
        <h1 className="text-xl">{title}</h1>
        <div className="flex flex-wrap items-center gap-fib-1">
          {children}
          <HeaderSlot />
        </div>
      </div>
      {progress ? (
        <div className="flex flex-col gap-fib-1">
          <p className="flex justify-between text-sm text-muted-foreground">
            <span>{progress.label}</span>
            <span className="font-medium text-foreground">
              {progress.done}/{progress.total}
            </span>
          </p>
          <ProgressBar {...progress} />
        </div>
      ) : null}
    </div>
  );
}
