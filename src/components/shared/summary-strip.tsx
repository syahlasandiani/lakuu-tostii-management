import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

export type SummaryItem = {
  label: string;
  value: string;
  note?: string;
  // "warning": angka yang perlu perhatian; "danger": angka negatif.
  tone?: "warning" | "danger";
};

// Ringkasan angka dalam satu kartu bersekat (bukan kartu terpisah per angka), dipakai di Stok,
// Pembelian, Gaji, dan rincian karyawan supaya bentuknya sama di semua halaman.
export function SummaryStrip({ label, items }: { label: string; items: SummaryItem[] }) {
  return (
    <section
      aria-label={label}
      className={cn(
        cardClass,
        "grid divide-y sm:divide-x sm:divide-y-0",
        items.length === 2 && "sm:grid-cols-2",
        items.length === 3 && "sm:grid-cols-3",
        items.length >= 4 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1 p-fib-3">
          <p className="text-sm text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "text-xl font-semibold tabular-nums",
              item.tone === "warning" && "text-amber-800",
              item.tone === "danger" && "text-destructive",
            )}
          >
            {item.value}
          </p>
          {item.note ? <p className="text-xs text-muted-foreground">{item.note}</p> : null}
        </div>
      ))}
    </section>
  );
}
