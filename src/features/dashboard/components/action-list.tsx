import Link from "next/link";
import { CircleCheck, type LucideIcon } from "lucide-react";

import { cardClass } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ActionItem = {
  key: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href: string;
  // Teks tombol, misalnya "Periksa" atau "Koreksi".
  actionLabel: string;
};

// Hal yang perlu ditindaklanjuti Super Admin. Bentuknya sama dengan kartu tugas di dashboard
// karyawan: lingkaran ikon, judul, satu kalimat, dan satu tombol.
export function ActionList({ items }: { items: ActionItem[] }) {
  return (
    <section aria-labelledby="action-list-title" className="flex flex-col gap-fib-2">
      <div className="flex items-baseline justify-between gap-fib-2">
        <h2 id="action-list-title" className="text-lg">
          Perlu Ditindaklanjuti
        </h2>
        {items.length > 0 ? (
          <p className="text-sm text-muted-foreground">{items.length} hal</p>
        ) : null}
      </div>
      {items.length === 0 ? (
        <div
          className={cn(cardClass, "flex items-center gap-fib-2 bg-primary-soft/40 p-fib-3")}
          role="status"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CircleCheck className="size-5" aria-hidden />
          </span>
          <p className="text-sm">
            Semua laporan dan absensi sudah lengkap. Tidak ada yang perlu ditindaklanjuti.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-fib-2">
          {items.map((item) => (
            <li key={item.key} className={cn(cardClass, "flex items-center gap-fib-2 p-fib-3")}>
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800"
                aria-hidden
              >
                <item.icon className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-semibold">{item.title}</span>
                {item.detail ? (
                  <span className="text-sm text-muted-foreground">{item.detail}</span>
                ) : null}
              </span>
              <Button asChild variant="outline" className="h-11 shrink-0 px-fib-3">
                <Link href={item.href} aria-label={`${item.actionLabel}: ${item.title}`}>
                  {item.actionLabel}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
