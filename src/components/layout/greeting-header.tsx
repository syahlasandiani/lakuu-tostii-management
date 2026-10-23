// Pembuka dashboard (Super Admin dan karyawan): sapaan sebagai judul terbesar halaman, satu kalimat
// keadaan hari ini, dan bilah kemajuan laporan.
export function GreetingHeader({
  name,
  description,
  progress,
}: {
  name: string;
  description: string;
  progress?: { done: number; total: number; label: string };
}) {
  return (
    <div className="flex flex-col gap-fib-2">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl tracking-tight">Halo, {name}</h1>
        <p className="text-muted-foreground">{description}</p>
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
