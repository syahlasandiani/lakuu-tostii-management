import type { ActivityAction } from "@/features/activities/types";
import { cn } from "@/lib/utils";

export const actionLabel: Record<ActivityAction, string> = {
  create: "Dibuat",
  update: "Diubah",
  approve: "Disetujui",
  reject: "Ditolak",
  cancel: "Dibatalkan",
};

const actionColor: Record<ActivityAction, { badge: string; dot: string }> = {
  create: { badge: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-600" },
  update: { badge: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  approve: { badge: "bg-sky-50 text-sky-700", dot: "bg-sky-600" },
  reject: { badge: "bg-red-50 text-red-700", dot: "bg-red-600" },
  cancel: { badge: "bg-zinc-100 text-zinc-700", dot: "bg-zinc-500" },
};

export function ActionBadge({ action }: { action: ActivityAction }) {
  const color = actionColor[action];
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        color.badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", color.dot)} aria-hidden />
      {actionLabel[action]}
    </span>
  );
}
