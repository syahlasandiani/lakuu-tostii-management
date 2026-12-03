import Link from "next/link";

import { pillTabClass } from "@/components/shared/pill-tab";
import { cn } from "@/lib/utils";

type DayTabsProps = {
  days: { date: string; status: string }[];
  active: string;
  today: string;
  // Halaman yang sedang dibuka, misalnya "/outlet/counts".
  basePath: string;
  label: string;
};

// Pilihan "Hari ini" atau "Kemarin" untuk isian harian admin outlet, beserta statusnya.
export function DayTabs({ days, active, today, basePath, label }: DayTabsProps) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-fib-1">
      {days.map((day) => (
        <Link
          key={day.date}
          href={day.date === today ? basePath : `${basePath}?date=${day.date}`}
          aria-current={day.date === active ? "page" : undefined}
          className={pillTabClass(day.date === active)}
        >
          {day.date === today ? "Hari ini" : "Kemarin"}
          <span
            className={cn(
              "text-xs font-normal",
              day.date === active ? "text-primary-foreground/80" : "text-muted-foreground",
            )}
          >
            {day.status}
          </span>
        </Link>
      ))}
    </nav>
  );
}
