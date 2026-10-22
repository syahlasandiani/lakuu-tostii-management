import Link from "next/link";
import { ArrowRight, CircleCheck, type LucideIcon } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

export type ActionItem = {
  key: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href: string;
  // "urgent": sudah lewat waktunya (misalnya isian kemarin belum ada).
  tone: "urgent" | "normal";
};

// Semua hal yang perlu diurus Super Admin, satu baris satu tindakan dengan tautan langsung.
export function ActionList({ items }: { items: ActionItem[] }) {
  return (
    <SectionCard
      title="Perlu Tindakan"
      action={
        <p className="text-sm text-muted-foreground">
          {items.length === 0 ? "Tidak ada" : `${items.length} hal`}
        </p>
      }
    >
      {items.length === 0 ? (
        <p className="flex items-center gap-fib-1 text-sm text-emerald-700">
          <CircleCheck className="size-5" aria-hidden />
          Semua beres. Tidak ada yang perlu ditindaklanjuti.
        </p>
      ) : (
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={item.key} className="border-b last:border-0">
              <Link
                href={item.href}
                className="-mx-fib-1 flex min-h-14 items-center gap-fib-2 rounded-lg px-fib-1 py-fib-1 transition-colors hover:bg-surface"
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg",
                    item.tone === "urgent"
                      ? "bg-amber-50 text-amber-700"
                      : "bg-primary-soft text-primary",
                  )}
                >
                  <item.icon className="size-[1.125rem]" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="text-sm font-medium">{item.title}</span>
                  {item.detail ? (
                    <span className="text-xs text-muted-foreground">{item.detail}</span>
                  ) : null}
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
