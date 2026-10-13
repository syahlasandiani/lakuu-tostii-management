import { ArrowDown, ArrowUp, Minus } from "lucide-react";

import { cn } from "@/lib/utils";

type TrendProps = {
  current: number;
  previous: number;
  // Keterangan pembanding, misalnya "dari kemarin".
  label: string;
  // Untuk pengeluaran, naik berarti buruk.
  invert?: boolean;
};

export function Trend({ current, previous, label, invert }: TrendProps) {
  if (previous === 0) {
    return <p className="text-xs text-muted-foreground">Belum ada pembanding</p>;
  }
  const change = Math.round(((current - previous) / previous) * 100);
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus;
  const good = invert ? change < 0 : change > 0;

  return (
    <p className="flex items-center gap-1 text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          change === 0 ? "text-muted-foreground" : good ? "text-emerald-700" : "text-red-700",
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {Math.abs(change)}%
      </span>
      {label}
    </p>
  );
}
