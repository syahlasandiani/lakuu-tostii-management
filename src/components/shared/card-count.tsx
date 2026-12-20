import { toneStyle, type StatusTone } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";

export type CardCountItem = {
  value: number;
  label: string;
  // Tanpa tone: jumlah biasa ("127 barang"). Dengan tone: pil berwarna seperti status di tabel.
  tone?: StatusTone;
};

// Jumlah di kepala kartu tabel, sama di semua halaman: jumlah biasa lalu pil berwarna. Pengganti
// kotak ringkasan besar (keputusan 18 Desember 2026), supaya angka ringkas berada di dekat tabelnya.
export function CardCount({ items }: { items: CardCountItem[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-fib-3 gap-y-fib-1 text-sm">
      {items.map((item) =>
        item.tone ? (
          <li
            key={item.label}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium",
              toneStyle[item.tone].pill,
            )}
          >
            <span
              className={cn("size-1.5 shrink-0 rounded-full", toneStyle[item.tone].dot)}
              aria-hidden
            />
            {item.label}
            <span className="text-sm font-semibold">{item.value}</span>
          </li>
        ) : (
          <li key={item.label} className="text-muted-foreground">
            <span className="font-medium text-foreground">{item.value}</span> {item.label}
          </li>
        ),
      )}
    </ul>
  );
}
