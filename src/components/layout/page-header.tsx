import { HeaderSlot } from "@/components/layout/header-slot";

export { HeaderSlot };

type PageHeaderProps = {
  title: React.ReactNode;
  description?: string;
  // Tombol aksi di sisi kanan judul.
  children?: React.ReactNode;
};

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-row items-center justify-between gap-fib-2">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="flex flex-wrap items-center gap-fib-1 text-xl">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {/* Tombol sebaris di kanan selama muat dalam 61,8% lebar (golden ratio), supaya judul selalu
          kebagian setidaknya 38,2%; pilihan yang lebih panjang turun baris. Lonceng di ujungnya. */}
      <div className="flex max-w-[61.8%] shrink-0 flex-wrap items-center justify-end gap-fib-1">
        {children}
        <HeaderSlot />
      </div>
    </div>
  );
}
