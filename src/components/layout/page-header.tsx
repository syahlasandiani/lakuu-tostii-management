import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: React.ReactNode;
  description?: string;
  // Tombol aksi di sisi kanan judul.
  children?: React.ReactNode;
};

// Tempat lonceng notifikasi Super Admin di laptop: di ujung kanan baris judul halaman
// (dipasang oleh NotificationBellSlot di AppShell).
export function HeaderSlot() {
  return <span data-header-slot className="hidden lg:contents" suppressHydrationWarning />;
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="flex flex-wrap items-center gap-fib-1 text-xl">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {/* Tanpa tombol, baris kanan hanya berisi lonceng (laptop), jadi di HP disembunyikan. */}
      <div className={cn("flex flex-wrap items-center gap-fib-1", !children && "hidden lg:flex")}>
        {children}
        <HeaderSlot />
      </div>
    </div>
  );
}
