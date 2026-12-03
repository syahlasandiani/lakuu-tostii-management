import { HeaderSlot } from "@/components/layout/header-slot";
import { cn } from "@/lib/utils";

export { HeaderSlot };

type PageHeaderProps = {
  title: React.ReactNode;
  description?: string;
  // Tombol aksi di sisi kanan judul.
  children?: React.ReactNode;
};

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="flex flex-wrap items-center gap-fib-1 text-xl">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {/* Tanpa tombol, baris kanan hanya berisi lonceng (laptop), jadi di HP disembunyikan. */}
      {/* Laptop: tombol sebaris di kanan selama muat dalam 61,8% lebar (golden ratio), supaya
          judul selalu kebagian setidaknya 38,2%; pilihan yang lebih panjang turun baris. */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-fib-1 lg:max-w-[61.8%] lg:shrink-0 lg:justify-end",
          !children && "hidden lg:flex",
        )}
      >
        {children}
        <HeaderSlot />
      </div>
    </div>
  );
}
