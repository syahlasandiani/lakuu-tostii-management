import type { LucideIcon } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  // Baris kecil di bawah angka: tren atau keterangan.
  footer: React.ReactNode;
  // Ringkas di HP: tanpa ikon dan keterangan, supaya tiga kartu muat sebaris.
  dense?: boolean;
};

export function StatCard({ label, value, icon: Icon, footer, dense }: StatCardProps) {
  return (
    <div className={cn(cardClass, "flex flex-col justify-between gap-fib-2 p-fib-2 sm:p-fib-3")}>
      <div className="flex items-start justify-between gap-fib-1">
        <p className={cn("text-muted-foreground", dense ? "text-xs sm:text-sm" : "text-sm")}>
          {label}
        </p>
        <span
          className={cn(
            "size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary",
            dense ? "hidden sm:flex" : "flex",
          )}
          aria-hidden
        >
          <Icon className="size-[1.125rem]" />
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold sm:text-xl">{value}</p>
        <div className={cn(dense && "hidden sm:block")}>{footer}</div>
      </div>
    </div>
  );
}
