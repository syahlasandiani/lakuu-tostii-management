import type { LucideIcon } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  // Tanpa bentuk kartu, untuk dipakai di dalam kartu lain.
  plain?: boolean;
  // Tindakan atau keterangan di bawah teks, misalnya tombol.
  children?: React.ReactNode;
};

export function EmptyState({ icon: Icon, title, description, plain, children }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-fib-2 px-fib-3 py-fib-5 text-center",
        !plain && cardClass,
      )}
    >
      <span className="flex size-[3.4375rem] items-center justify-center rounded-full bg-latte text-latte-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {description ? (
          <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
