import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

export type SummaryItem = {
  label: string;
  value: string;
  note?: string;
  // "warning": angka yang perlu perhatian; "danger": angka negatif.
  tone?: "warning" | "danger";
};

// Ringkasan angka dalam satu kartu bersekat (bukan kartu terpisah per angka), supaya bentuknya sama
// di semua halaman. Di HP tiap angka satu baris ringkas (label kiri, angka kanan); mulai tablet
// berdiri sebagai kolom.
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
        <div
          key={item.label}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-fib-2 gap-y-0.5 px-fib-3 py-fib-2 sm:flex sm:flex-col sm:items-stretch sm:gap-1 sm:p-fib-3"
        >
          <p className="text-sm text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "col-start-2 row-start-1 text-right text-lg font-semibold sm:text-left sm:text-xl",
              item.tone === "warning" && "text-amber-800",
              item.tone === "danger" && "text-destructive",
            )}
          >
            {item.value}
          </p>
          {item.note ? (
            <p className="col-span-2 text-xs text-muted-foreground">{item.note}</p>
          ) : null}
        </div>
      ))}
    </section>
  );
}
