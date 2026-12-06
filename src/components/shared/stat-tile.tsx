import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

// Kartu satu angka (label, angka, keterangan). Bila punya tautan, seluruh kartu bisa diklik.
export function StatTile({
  label,
  value,
  note,
  tone,
  href,
  className,
}: {
  label: string;
  value: string;
  note?: string;
  // "warning": angka yang perlu perhatian; "danger": angka negatif.
  tone?: "warning" | "danger";
  href?: string;
  className?: string;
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
          "mt-fib-1 text-xl font-semibold",
          tone === "warning" && "text-amber-800",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </p>
      {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
    </>
  );
  const base = cn(cardClass, "group flex min-w-0 flex-col p-fib-2 sm:px-fib-3", className);
  return href ? (
    <Link
      href={href}
      className={cn(base, "transition-colors duration-150 ease-out hover:border-foreground/20")}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
