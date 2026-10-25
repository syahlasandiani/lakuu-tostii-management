import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpRight } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

// Kartu satu angka (label, angka besar, keterangan). Bila punya tautan, seluruh kartu bisa diklik.
export function StatTile({
  label,
  value,
  note,
  tone,
  href,
  trend,
}: {
  label: string;
  value: string;
  note?: string;
  // Perubahan dibanding periode pembanding, dalam persen; naik hijau, turun merah.
  trend?: { percent: number; label: string };
  // "warning": angka yang perlu perhatian; "danger": angka negatif.
  tone?: "warning" | "danger";
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-fib-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        {href ? (
          <ArrowUpRight
            className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
            aria-hidden
          />
        ) : null}
      </div>
      <p
        className={cn(
          "mt-fib-2 text-2xl font-semibold",
          tone === "warning" && "text-amber-800",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </p>
      {trend ? (
        <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              trend.percent >= 0 ? "text-emerald-700" : "text-destructive",
            )}
          >
            {trend.percent >= 0 ? (
              <ArrowUp className="size-4" aria-label="Naik" />
            ) : (
              <ArrowDown className="size-4" aria-label="Turun" />
            )}
            {Math.abs(trend.percent).toLocaleString("id-ID", { maximumFractionDigits: 0 })}%
          </span>
          {trend.label}
        </p>
      ) : null}
      {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
    </>
  );
  const className = cn(cardClass, "group flex min-w-0 flex-col p-fib-3");
  return href ? (
    <Link href={href} className={cn(className, "transition-shadow hover:shadow-md")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
