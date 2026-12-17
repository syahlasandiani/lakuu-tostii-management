import { cardClass } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";

export type SummaryItem = {
  label: string;
  value: string;
  note?: string;
  // "warning": angka yang perlu perhatian; "danger": angka negatif; "muted": angka yang tidak perlu
  // diperhatikan (misalnya selisih nol).
  tone?: "warning" | "danger" | "muted";
};

// Ringkasan angka dalam satu kartu bersekat (bukan kartu terpisah per angka), supaya bentuknya sama
// di semua halaman.
export function SummaryStrip({ label, items }: { label: string; items: SummaryItem[] }) {
  return (
    <section
      aria-label={label}
      className={cn(
        cardClass,
        "grid divide-x",
        items.length === 2 && "grid-cols-2",
        items.length === 3 && "grid-cols-3",
        items.length === 4 && "grid-cols-4",
        items.length >= 5 && "grid-cols-5",
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1 p-fib-3">
          <p className="text-sm text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              // Lima angka sebaris: huruf sedikit lebih kecil supaya angka jutaan tidak bertabrakan.
              items.length >= 5 ? "text-lg font-semibold" : "text-xl font-semibold",
              item.tone === "warning" && "text-warning",
              item.tone === "danger" && "text-destructive",
              item.tone === "muted" && "text-muted-foreground",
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
